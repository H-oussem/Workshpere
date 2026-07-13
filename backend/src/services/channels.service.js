const prisma = require('../utils/prisma');
const { CHANNEL_LIST_SELECT, MESSAGE_PREVIEW_SELECT } = require('../utils/channelSelect');
const { USER_SELECT } = require('../utils/userSelect');
const messagesService = require('./messages.service');

const ANNOUNCEMENT_CHANNEL_NAME = 'Announcements';

async function ensureAnnouncementChannel() {
  // Find existing announcement channel
  let channel = await prisma.channel.findFirst({
    where: { type: 'ANNOUNCEMENT', deletedAt: null },
  });

  if (!channel) {
    // Find first active admin to be creator, fallback to lowest-id active user
    const creator = await prisma.user.findFirst({
      where: { isActive: true, deletedAt: null, role: 'ADMIN' },
      orderBy: { id: 'asc' },
    }) || await prisma.user.findFirst({
      where: { isActive: true, deletedAt: null },
      orderBy: { id: 'asc' },
    });

    if (!creator) return null; // No users yet — skip silently

    channel = await prisma.channel.create({
      data: {
        name: ANNOUNCEMENT_CHANNEL_NAME,
        type: 'ANNOUNCEMENT',
        createdBy: creator.id,
      },
    });
  }

  await syncAnnouncementMembers(channel.id);
  return channel;
}

// Creates a brand-new workspace's announcement channel with just its
// founding admin as the sole member. Safe by construction (a workspace has
// exactly one member at creation time) — unlike syncAnnouncementMembers
// below, which is workspace-unaware and still scheduled for its Phase 3 fix.
// Accepts an optional transaction client so callers (e.g. auth.service.js's
// registerUser) can keep user+workspace+membership+channel atomic.
async function createWorkspaceAnnouncementChannel(client, workspaceId, creatorUserId) {
  const db = client || prisma;
  const channel = await db.channel.create({
    data: {
      workspaceId,
      name: ANNOUNCEMENT_CHANNEL_NAME,
      type: 'ANNOUNCEMENT',
      createdBy: creatorUserId,
    },
  });
  await db.channelMember.create({
    data: { channelId: channel.id, userId: creatorUserId },
  });
  return channel;
}

async function syncAnnouncementMembers(channelId) {
  const allActiveUsers = await prisma.user.findMany({
    where: { isActive: true, deletedAt: null },
    select: { id: true },
  });

  const existingMembers = await prisma.channelMember.findMany({
    where: { channelId },
    select: { userId: true },
  });

  const existingIds = new Set(existingMembers.map((m) => m.userId));
  const missing = allActiveUsers.filter((u) => !existingIds.has(u.id));

  if (missing.length > 0) {
    await prisma.channelMember.createMany({
      data: missing.map((u) => ({ channelId, userId: u.id })),
      skipDuplicates: true,
    });
  }
}

async function assertCanPostToChannel(channelId, userId, role) {
  const channel = await prisma.channel.findFirst({
    where: { id: Number(channelId), deletedAt: null },
  });

  if (!channel) throw { status: 404, message: 'Channel not found' };

  // Check membership
  const member = await prisma.channelMember.findUnique({
    where: { channelId_userId: { channelId: Number(channelId), userId: Number(userId) } },
  });
  if (!member) throw { status: 403, message: 'You are not a member of this channel' };

  // Announcement channels: only ADMIN and MANAGER can post
  if (channel.type === 'ANNOUNCEMENT' && role === 'EMPLOYEE') {
    throw { status: 403, message: 'Only admins and managers can post in announcement channels' };
  }
}

function getDmPeerUserId(channel, userId) {
  if (channel?.type !== 'DM' || !channel.members) return null;
  const peer = channel.members.find((m) => Number(m.userId) !== Number(userId));
  return peer ? Number(peer.userId) : null;
}

function resolveChannelName(channel, userId) {
  if (channel?.type === 'DM') {
    const peer = channel.members?.find((m) => Number(m.userId) !== Number(userId));
    return peer?.user?.name || 'Direct message';
  }
  if (channel?.type === 'ANNOUNCEMENT') {
    return channel.name || ANNOUNCEMENT_CHANNEL_NAME;
  }
  if (channel?.type === 'GROUP') {
    return channel.name || 'Group';
  }
  return channel?.name || 'Channel';
}

function dedupeDmChannels(channels, userId) {
  const seenPeerIds = new Set();
  return channels.filter((ch) => {
    if (ch.type !== 'DM') return true;
    const peerId = getDmPeerUserId(ch, userId);
    if (peerId == null) return true;
    if (seenPeerIds.has(peerId)) return false;
    seenPeerIds.add(peerId);
    return true;
  });
}

async function findDmChannelIdsForPair(tx, userIdA, userIdB) {
  const rows = await tx.$queryRaw`
    SELECT c.id
    FROM "Channel" c
    JOIN "ChannelMember" cm ON cm."channelId" = c.id
    WHERE c.type = 'DM' AND c."deletedAt" IS NULL
    GROUP BY c.id
    HAVING COUNT(*) = 2
      AND COUNT(*) FILTER (WHERE cm."userId" = ${userIdA}) = 1
      AND COUNT(*) FILTER (WHERE cm."userId" = ${userIdB}) = 1
    ORDER BY c.id ASC
  `;
  return rows.map((row) => Number(row.id));
}

async function consolidateDuplicateDmChannels(tx, channelIds) {
  if (channelIds.length <= 1) return channelIds[0] ?? null;

  const [canonicalId, ...duplicateIds] = channelIds;

  for (const duplicateId of duplicateIds) {
    const messageCount = await tx.message.count({
      where: { channelId: duplicateId, deletedAt: null },
    });

    if (messageCount > 0) {
      await tx.message.updateMany({
        where: { channelId: duplicateId, deletedAt: null },
        data: { channelId: canonicalId },
      });
    }

    await tx.channel.update({
      where: { id: duplicateId },
      data: { deletedAt: new Date() },
    });
  }

  return canonicalId;
}

async function loadChannelListItem(tx, channelId, userId) {
  const ch = await tx.channel.findFirst({
    where: { id: channelId, deletedAt: null },
    select: {
      ...CHANNEL_LIST_SELECT,
      messages: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: MESSAGE_PREVIEW_SELECT,
      },
    },
  });

  if (!ch) return null;

  const memberRow = ch.members.find((m) => Number(m.userId) === Number(userId));
  const unreadCount = await tx.message.count({
    where: {
      channelId: ch.id,
      deletedAt: null,
      senderId: { not: userId },
      createdAt: { gt: memberRow?.lastReadAt || new Date(0) },
    },
  });

  const { messages, ...channelData } = ch;
  return {
    ...channelData,
    lastMessage: messages[0] || null,
    unreadCount,
  };
}

async function listChannelsForUser(userId) {
  const numericUserId = Number(userId);
  const channels = await prisma.channel.findMany({
    where: {
      deletedAt: null,
      members: {
        some: { userId: numericUserId },
      },
    },
    select: {
      ...CHANNEL_LIST_SELECT,
      messages: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: MESSAGE_PREVIEW_SELECT,
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const enriched = await Promise.all(
    channels.map(async (ch) => {
      const memberRow = ch.members.find((m) => Number(m.userId) === numericUserId);
      const unreadCount = await prisma.message.count({
        where: {
          channelId: ch.id,
          deletedAt: null,
          senderId: { not: numericUserId },
          createdAt: { gt: memberRow?.lastReadAt || new Date(0) },
        },
      });

      const { messages, ...channelData } = ch;
      return {
        ...channelData,
        lastMessage: messages[0] || null,
        unreadCount,
      };
    })
  );

  return dedupeDmChannels(enriched, numericUserId);
}

async function findOrCreateDm(currentUserId, targetUserId, workspaceId) {
  const currentId = Number(currentUserId);
  const targetId = Number(targetUserId);

  if (currentId === targetId) {
    const error = new Error('Self-directed direct messaging contexts are strictly prohibited');
    error.status = 400;
    throw error;
  }

  const targetUser = await prisma.user.findFirst({
    where: { id: targetId, isActive: true, deletedAt: null },
  });

  if (!targetUser) {
    const error = new Error('The requested target conversation user context is inactive or missing');
    error.status = 404;
    throw error;
  }

  const lockKey = Math.min(currentId, targetId) * 1_000_000 + Math.max(currentId, targetId);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey})`;

    const existingIds = await findDmChannelIdsForPair(tx, currentId, targetId);

    if (existingIds.length > 0) {
      const canonicalId = await consolidateDuplicateDmChannels(tx, existingIds);
      const channel = await loadChannelListItem(tx, canonicalId, currentId);
      return { channel, wasCreated: false };
    }

    const channel = await tx.channel.create({
      data: {
        workspaceId,
        type: 'DM',
        createdBy: currentId,
        name: null,
      },
    });

    await tx.channelMember.createMany({
      data: [
        { channelId: channel.id, userId: currentId, lastReadAt: new Date() },
        { channelId: channel.id, userId: targetId, lastReadAt: new Date() },
      ],
    });

    const fullChannel = await loadChannelListItem(tx, channel.id, currentId);
    return { channel: fullChannel, wasCreated: true };
  });
}

async function createGroupChannel(creatorId, { name, memberIds }, workspaceId) {
  const uniqueMembers = Array.from(
    new Set([creatorId, ...memberIds.map((id) => parseInt(id, 10))])
  );

  const createdChannel = await prisma.$transaction(async (tx) => {
    const channel = await tx.channel.create({
      data: {
        workspaceId,
        type: 'GROUP',
        name,
        createdBy: creatorId,
      },
    });

    await tx.channelMember.createMany({
      data: uniqueMembers.map((uid) => ({
        channelId: channel.id,
        userId: uid,
        lastReadAt: new Date(),
      })),
    });

    return channel;
  });

  const fullChannel = await prisma.channel.findUnique({
    where: { id: createdChannel.id },
    select: CHANNEL_LIST_SELECT,
  });

  return {
    channel: {
      ...fullChannel,
      lastMessage: null,
      unreadCount: 0,
    },
    memberIds: uniqueMembers,
  };
}

async function getChannelById(channelId, userId) {
  const channel = await prisma.channel.findFirst({
    where: {
      id: channelId,
      deletedAt: null,
      members: { some: { userId } },
    },
    select: {
      ...CHANNEL_LIST_SELECT,
      messages: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: MESSAGE_PREVIEW_SELECT,
      },
    },
  });

  if (!channel) return null;

  const memberRow = channel.members.find((m) => m.userId === userId);
  const unreadCount = await prisma.message.count({
    where: {
      channelId: channel.id,
      deletedAt: null,
      senderId: { not: userId },
      createdAt: { gt: memberRow?.lastReadAt || new Date(0) },
    },
  });

  const { messages, ...channelData } = channel;
  return {
    ...channelData,
    lastMessage: messages[0] || null,
    unreadCount,
  };
}

function assertCanManageGroupMembers(channel, actorUserId, actorRole) {
  const isCreator = Number(channel.createdBy) === Number(actorUserId);
  const isAdmin = actorRole === 'ADMIN';
  if (!isCreator && !isAdmin) {
    const error = new Error('Forbidden: Only the group creator or an admin can manage members');
    error.status = 403;
    throw error;
  }
}

const GROUP_MEMBER_SELECT = {
  userId: true,
  lastReadAt: true,
  joinedAt: true,
  user: { select: USER_SELECT },
};

async function addGroupMember(channelId, actorUserId, actorRole, targetUserId) {
  const cId = Number(channelId);
  const targetId = Number(targetUserId);

  const channel = await prisma.channel.findFirst({
    where: { id: cId, deletedAt: null },
    select: { id: true, type: true, createdBy: true },
  });

  if (!channel) {
    const error = new Error('Channel not found or has been deleted');
    error.status = 404;
    throw error;
  }

  if (channel.type !== 'GROUP') {
    const error = new Error('Member management is only allowed in group channels');
    error.status = 400;
    throw error;
  }

  assertCanManageGroupMembers(channel, actorUserId, actorRole);

  const targetUser = await prisma.user.findFirst({
    where: { id: targetId, isActive: true, deletedAt: null },
  });

  if (!targetUser) {
    const error = new Error('The requested user is inactive or missing');
    error.status = 404;
    throw error;
  }

  const existingMember = await prisma.channelMember.findUnique({
    where: { channelId_userId: { channelId: cId, userId: targetId } },
  });

  const member = await prisma.channelMember.upsert({
    where: { channelId_userId: { channelId: cId, userId: targetId } },
    create: {
      channelId: cId,
      userId: targetId,
      lastReadAt: new Date(),
    },
    update: {},
    select: GROUP_MEMBER_SELECT,
  });

  await prisma.channel.update({
    where: { id: cId },
    data: { updatedAt: new Date() },
  });

  return { member, wasAlreadyMember: Boolean(existingMember) };
}

async function removeGroupMember(channelId, actorUserId, actorRole, targetUserId) {
  const cId = Number(channelId);
  const actorId = Number(actorUserId);
  const targetId = Number(targetUserId);
  const isSelfRemove = targetId === actorId;

  const channel = await prisma.channel.findFirst({
    where: { id: cId, deletedAt: null },
    select: { id: true, type: true, createdBy: true },
  });

  if (!channel) {
    const error = new Error('Channel not found or has been deleted');
    error.status = 404;
    throw error;
  }

  if (channel.type !== 'GROUP') {
    const error = new Error('Member management is only allowed in group channels');
    error.status = 400;
    throw error;
  }

  const memberCount = await prisma.channelMember.count({ where: { channelId: cId } });
  if (memberCount <= 2) {
    const error = new Error('Cannot remove member: group must keep at least 2 members');
    error.status = 400;
    throw error;
  }

  if (!isSelfRemove) {
    assertCanManageGroupMembers(channel, actorId, actorRole);
    if (Number(channel.createdBy) === targetId) {
      const error = new Error('Cannot remove the group creator');
      error.status = 400;
      throw error;
    }
  }

  const targetMember = await prisma.channelMember.findUnique({
    where: { channelId_userId: { channelId: cId, userId: targetId } },
  });

  if (!targetMember) {
    const error = new Error('User is not a member of this channel');
    error.status = 404;
    throw error;
  }

  if (isSelfRemove) {
    // Group creator left; management now requires ADMIN role until V2 transfer feature.
  }

  await prisma.channelMember.delete({
    where: { channelId_userId: { channelId: cId, userId: targetId } },
  });

  await prisma.channel.update({
    where: { id: cId },
    data: { updatedAt: new Date() },
  });

  return { channelId: cId, userId: targetId, removed: true };
}

async function markChannelRead(channelId, userId) {
  const now = new Date();
  await prisma.channelMember.update({
    where: {
      channelId_userId: { channelId, userId },
    },
    data: {
      lastReadAt: now,
    },
  });
  return now;
}

async function getChannelMemberUserIds(channelId) {
  const members = await prisma.channelMember.findMany({
    where: {
      channelId,
      channel: { deletedAt: null },
    },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}

function broadcastMessageNew(io, channelId, message, memberIds) {
  io.to(`channel:${channelId}`).emit('message_new', message);
  memberIds.forEach((userId) => {
    io.to(`user:${userId}`).emit('message_new', message);
  });
}

function broadcastMessageDeleted(io, channelId, payload, memberIds) {
  io.to(`channel:${channelId}`).emit('message_deleted', payload);
  memberIds.forEach((userId) => {
    io.to(`user:${userId}`).emit('message_deleted', payload);
  });
}

async function getDmChannelIdForPair(userIdA, userIdB) {
  const ids = await prisma.$transaction(async (tx) => {
    return findDmChannelIdsForPair(tx, Number(userIdA), Number(userIdB));
  });
  if (ids.length === 0) return null;
  return ids[0];
}

async function postCallEventToDm(io, callLog) {
  if (!callLog?.id) return null;

  const { channel, wasCreated } = await findOrCreateDm(
    callLog.initiatorId,
    callLog.receiverId
  );

  if (wasCreated && io) {
    io.to(`user:${callLog.initiatorId}`).emit('channel_new', channel);
    io.to(`user:${callLog.receiverId}`).emit('channel_new', channel);
  }

  const channelId = channel.id;

  const message = await messagesService.createCallEventMessage({
    channelId,
    initiatorId: callLog.initiatorId,
    callLogId: callLog.id,
  });

  const memberIds = await getChannelMemberUserIds(channelId);
  broadcastMessageNew(io, channelId, message, memberIds);
  return message;
}

module.exports = {
  ensureAnnouncementChannel,
  createWorkspaceAnnouncementChannel,
  syncAnnouncementMembers,
  assertCanPostToChannel,
  listChannelsForUser,
  findOrCreateDm,
  createGroupChannel,
  addGroupMember,
  removeGroupMember,
  assertCanManageGroupMembers,
  getChannelById,
  markChannelRead,
  getChannelMemberUserIds,
  broadcastMessageNew,
  broadcastMessageDeleted,
  getDmChannelIdForPair,
  postCallEventToDm,
  resolveChannelName,
  getDmPeerUserId,
};
