const prisma = require('../utils/prisma');
const { CHANNEL_LIST_SELECT, MESSAGE_PREVIEW_SELECT } = require('../utils/channelSelect');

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

async function listChannelsForUser(userId) {
  const channels = await prisma.channel.findMany({
    where: {
      deletedAt: null,
      members: {
        some: { userId },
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

  return Promise.all(
    channels.map(async (ch) => {
      const memberRow = ch.members.find((m) => m.userId === userId);
      const unreadCount = await prisma.message.count({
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
    })
  );
}

async function findOrCreateDm(currentUserId, targetUserId) {
  if (currentUserId === targetUserId) {
    const error = new Error('Self-directed direct messaging contexts are strictly prohibited');
    error.status = 400;
    throw error;
  }

  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, isActive: true, deletedAt: null },
  });

  if (!targetUser) {
    const error = new Error('The requested target conversation user context is inactive or missing');
    error.status = 404;
    throw error;
  }

  const existingChannel = await prisma.channel.findFirst({
    where: {
      type: 'DM',
      deletedAt: null,
      AND: [
        { members: { some: { userId: currentUserId } } },
        { members: { some: { userId: targetUserId } } },
        { members: { every: { userId: { in: [currentUserId, targetUserId] } } } },
      ],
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

  if (existingChannel && existingChannel.members.length === 2) {
    const { messages, ...channelData } = existingChannel;
    return {
      channel: {
        ...channelData,
        lastMessage: messages[0] || null,
        unreadCount: 0,
      },
      wasCreated: false,
    };
  }

  const newChannel = await prisma.$transaction(async (tx) => {
    const channel = await tx.channel.create({
      data: {
        type: 'DM',
        createdBy: currentUserId,
        name: null,
      },
    });

    await tx.channelMember.createMany({
      data: [
        { channelId: channel.id, userId: currentUserId, lastReadAt: new Date() },
        { channelId: channel.id, userId: targetUserId, lastReadAt: new Date() },
      ],
    });

    return channel;
  });

  const fullChannel = await prisma.channel.findUnique({
    where: { id: newChannel.id },
    select: CHANNEL_LIST_SELECT,
  });

  return {
    channel: {
      ...fullChannel,
      lastMessage: null,
      unreadCount: 0,
    },
    wasCreated: true,
  };
}

async function createGroupChannel(creatorId, { name, memberIds }) {
  const uniqueMembers = Array.from(
    new Set([creatorId, ...memberIds.map((id) => parseInt(id, 10))])
  );

  const createdChannel = await prisma.$transaction(async (tx) => {
    const channel = await tx.channel.create({
      data: {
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

module.exports = {
  ensureAnnouncementChannel,
  syncAnnouncementMembers,
  assertCanPostToChannel,
  listChannelsForUser,
  findOrCreateDm,
  createGroupChannel,
  getChannelById,
  markChannelRead,
  getChannelMemberUserIds,
  broadcastMessageNew,
};
