const prisma = require('../utils/prisma');
const { MESSAGE_SELECT } = require('../utils/messageSelect');
const { validateAttachments } = require('../utils/attachmentValidation');

async function listMessages(channelId, userId, { beforeMessageId, limit = 50 }) {
  const takeLimit = Math.min(parseInt(limit, 10) || 50, 100);

  const channel = await prisma.channel.findFirst({
    where: { id: channelId, deletedAt: null },
    select: { type: true },
  });

  if (!channel) {
    const error = new Error('Channel not found');
    error.status = 404;
    throw error;
  }

  const queryConditions = {
    channelId,
    deletedAt: null,
  };

  if (beforeMessageId) {
    queryConditions.id = { lt: parseInt(beforeMessageId, 10) };
  }

  const orderBy =
    channel.type === 'ANNOUNCEMENT' || channel.type === 'GROUP' || channel.type === 'DM'
      ? [{ isPinned: 'desc' }, { createdAt: 'desc' }]
      : { createdAt: 'desc' };

  return prisma.message.findMany({
    where: queryConditions,
    select: MESSAGE_SELECT,
    orderBy,
    take: takeLimit,
  });
}

async function createCallEventMessage({ channelId, initiatorId, callLogId }) {
  return prisma.$transaction(async (tx) => {
    const message = await tx.message.create({
      data: {
        channelId: Number(channelId),
        senderId: Number(initiatorId),
        type: 'CALL_EVENT',
        callLogId: Number(callLogId),
        content: '',
      },
      select: MESSAGE_SELECT,
    });

    await tx.channel.update({
      where: { id: Number(channelId) },
      data: { updatedAt: new Date() },
    });

    return message;
  });
}

async function createMessage(channelId, senderId, content, attachments = []) {
  const normalizedContent = content?.trim() || '';
  const validatedAttachments = validateAttachments(attachments);

  if (!normalizedContent && validatedAttachments.length === 0) {
    const error = new Error('Message requires content or attachments');
    error.status = 400;
    throw error;
  }

  if (normalizedContent.length > 5000) {
    const error = new Error(
      'Payload size constraint violation: content exceeds maximum boundary'
    );
    error.status = 400;
    throw error;
  }

  return prisma.$transaction(async (tx) => {
    const message = await tx.message.create({
      data: {
        channelId,
        senderId,
        content: normalizedContent,
        ...(validatedAttachments.length > 0 && {
          attachments: {
            create: validatedAttachments.map((item) => ({
              fileUrl: item.fileUrl,
              fileName: item.fileName,
              fileSize: item.fileSize,
              fileType: item.fileType,
            })),
          },
        }),
      },
      select: MESSAGE_SELECT,
    });

    await tx.channel.update({
      where: { id: channelId },
      data: { updatedAt: new Date() },
    });

    return message;
  });
}

async function deleteMessage(messageId, userId, role) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    select: { id: true, channelId: true, senderId: true, type: true, deletedAt: true },
  });

  if (!message) {
    const error = new Error('The target message entity does not exist or has been modified');
    error.status = 404;
    throw error;
  }

  if (message.type === 'CALL_EVENT') {
    const error = new Error('Call event messages cannot be deleted');
    error.status = 403;
    throw error;
  }

  const membership = await prisma.channelMember.findUnique({
    where: {
      channelId_userId: {
        channelId: message.channelId,
        userId,
      },
    },
  });

  if (!membership) {
    const error = new Error('Forbidden: Active membership on message thread channel has been revoked');
    error.status = 403;
    throw error;
  }

  if (message.senderId !== userId && role !== 'ADMIN') {
    const error = new Error(
      'Forbidden: Insufficient authorization privileges to perform message soft-deletion'
    );
    error.status = 403;
    throw error;
  }

  const updatedMessage = await prisma.message.update({
    where: { id: messageId },
    data: { deletedAt: new Date() },
  });

  return {
    id: updatedMessage.id,
    channelId: updatedMessage.channelId,
    deletedAt: updatedMessage.deletedAt,
  };
}

async function setMessagePinned(messageId, userId, role, pinned, workspaceId) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    include: {
      channel: { select: { type: true, deletedAt: true, createdBy: true, workspaceId: true } },
    },
  });

  if (
    !message ||
    message.channel.deletedAt ||
    Number(message.channel.workspaceId) !== Number(workspaceId)
  ) {
    const error = new Error('The target message entity does not exist or has been modified');
    error.status = 404;
    throw error;
  }

  const channelType = message.channel.type;

  if (channelType === 'ANNOUNCEMENT') {
    if (role !== 'ADMIN' && role !== 'MANAGER') {
      const error = new Error('Forbidden: Insufficient authorization privileges to pin announcements');
      error.status = 403;
      throw error;
    }
  } else if (channelType === 'GROUP') {
    const canPin =
      role === 'ADMIN' ||
      role === 'MANAGER' ||
      Number(message.channel.createdBy) === Number(userId);
    if (!canPin) {
      const error = new Error('Forbidden: Insufficient authorization privileges to pin messages');
      error.status = 403;
      throw error;
    }
  } else if (channelType === 'DM') {
    const membership = await prisma.channelMember.findUnique({
      where: {
        channelId_userId: {
          channelId: message.channelId,
          userId,
        },
      },
    });

    if (!membership) {
      const error = new Error('Forbidden: Active membership on message thread channel has been revoked');
      error.status = 403;
      throw error;
    }
  } else {
    const error = new Error('Forbidden: Pinning is not allowed in this channel type');
    error.status = 403;
    throw error;
  }

  const updatedMessage = await prisma.message.update({
    where: { id: messageId },
    data: { isPinned: Boolean(pinned) },
    select: MESSAGE_SELECT,
  });

  return {
    message: updatedMessage,
    channelId: updatedMessage.channelId,
  };
}

module.exports = {
  listMessages,
  createMessage,
  createCallEventMessage,
  deleteMessage,
  setMessagePinned,
};
