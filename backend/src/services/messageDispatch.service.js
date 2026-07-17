const prisma = require('../utils/prisma');
const { parseMentionedUserIds } = require('../utils/mentionParser');
const {
  broadcastMessageNew,
  resolveChannelName,
} = require('./channels.service');
const {
  notifyAnnouncement,
  notifyChatMention,
  notifyDirectMessage,
  fetchAnnouncementRecipients,
} = require('./notification.service');

const DISPATCH_CHANNEL_SELECT = {
  id: true,
  name: true,
  type: true,
  workspaceId: true,
  members: {
    select: {
      userId: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          prefChatMention: true,
          prefDirectMessage: true,
          isActive: true,
          deletedAt: true,
        }, // email used for offline batched mention/DM emails
      },
    },
  },
};

async function loadChannelForDispatch(channelId) {
  return prisma.channel.findFirst({
    where: { id: Number(channelId), deletedAt: null },
    select: DISPATCH_CHANNEL_SELECT,
  });
}

/**
 * Broadcast a new message and dispatch notifications.
 * FR-COMM-10: rejects EMPLOYEE posts to ANNOUNCEMENT before any side effects.
 */
async function dispatchNewMessage(io, { channelId, message, sender }) {
  const channel = await loadChannelForDispatch(channelId);

  if (!channel) {
    throw { status: 404, message: 'Channel not found' };
  }

  if (channel.type === 'ANNOUNCEMENT' && sender.role === 'EMPLOYEE') {
    throw {
      status: 403,
      message: 'Only admins and managers can post in announcement channels',
    };
  }

  const actor = {
    userId: sender.userId,
    name: message.sender?.name || sender.name || 'Someone',
    role: sender.role,
  };

  const memberIds = channel.members.map((m) => m.userId);
  broadcastMessageNew(io, channelId, message, memberIds);

  if (channel.type === 'ANNOUNCEMENT') {
    const recipients = await fetchAnnouncementRecipients(sender.userId, channel.workspaceId);
    await notifyAnnouncement(io, {
      channelId,
      message,
      actor,
      recipients,
      workspaceId: channel.workspaceId,
    });
  }

  const channelName = resolveChannelName(channel, sender.userId);
  const mentionedUserIds = parseMentionedUserIds(
    message.content,
    channel.members,
    sender.userId,
    channel.type
  );

  if (mentionedUserIds.length > 0) {
    await notifyChatMention(io, {
      channelId,
      channelName,
      message,
      mentionedUserIds,
      actor,
      members: channel.members,
      workspaceId: channel.workspaceId,
    });
  }

  if (channel.type === 'DM') {
    const peerMember = channel.members.find((m) => Number(m.userId) !== Number(sender.userId));
    if (peerMember?.user && !mentionedUserIds.includes(Number(peerMember.userId))) {
      await notifyDirectMessage(io, {
        channelId,
        message,
        actor,
        recipient: peerMember.user,
        workspaceId: channel.workspaceId,
      });
    }
  }
}

module.exports = {
  dispatchNewMessage,
  loadChannelForDispatch,
};
