const prisma = require('../utils/prisma');
const { MESSAGE_SELECT } = require('../utils/messageSelect');
const { validateAttachments } = require('../utils/attachmentValidation');

async function listMessages(channelId, userId, { beforeMessageId, limit = 50 }) {
  const takeLimit = Math.min(parseInt(limit, 10) || 50, 100);
  const queryConditions = {
    channelId,
    deletedAt: null,
  };

  if (beforeMessageId) {
    const reference = await prisma.message.findFirst({
      where: { id: parseInt(beforeMessageId, 10), channelId, deletedAt: null },
    });

    if (!reference) {
      const error = new Error('Cursor reference sequence target element not found');
      error.status = 404;
      throw error;
    }

    queryConditions.createdAt = { lt: reference.createdAt };
  }

  return prisma.message.findMany({
    where: queryConditions,
    select: MESSAGE_SELECT,
    orderBy: { createdAt: 'desc' },
    take: takeLimit,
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
  });

  if (!message) {
    const error = new Error('The target message entity does not exist or has been modified');
    error.status = 404;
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

module.exports = {
  listMessages,
  createMessage,
  deleteMessage,
};
