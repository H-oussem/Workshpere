const prisma = require('../utils/prisma');

// TODO: V2 cron for retention (e.g. delete rows older than 90 days)

function toClientShape(row) {
  const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
  return {
    id: row.id,
    type: row.type,
    ...payload,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function deliverNotification(io, userId, workspaceId, { type, payload }) {
  const row = await prisma.notification.create({
    data: {
      userId: Number(userId),
      workspaceId: Number(workspaceId),
      type,
      payload,
    },
  });

  const clientPayload = toClientShape(row);

  if (io) {
    io.to(`user:${userId}`).emit('notification_receive', clientPayload);
  }

  return row;
}

async function listNotifications(userId, workspaceId, { limit = 50, beforeId } = {}) {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 50);
  const where = { userId: Number(userId), workspaceId: Number(workspaceId) };

  if (beforeId != null) {
    where.id = { lt: Number(beforeId) };
  }

  const rows = await prisma.notification.findMany({
    where,
    orderBy: { id: 'desc' },
    take,
  });

  return rows.map(toClientShape);
}

async function getUnreadCount(userId, workspaceId) {
  return prisma.notification.count({
    where: { userId: Number(userId), workspaceId: Number(workspaceId), readAt: null },
  });
}

async function markNotificationRead(userId, workspaceId, notificationId) {
  const notification = await prisma.notification.findFirst({
    where: { id: Number(notificationId), userId: Number(userId), workspaceId: Number(workspaceId) },
  });

  if (!notification) {
    const error = new Error('Notification not found');
    error.status = 404;
    throw error;
  }

  if (notification.readAt) {
    return toClientShape(notification);
  }

  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() },
  });

  return toClientShape(updated);
}

async function markAllNotificationsRead(userId, workspaceId) {
  await prisma.notification.updateMany({
    where: { userId: Number(userId), workspaceId: Number(workspaceId), readAt: null },
    data: { readAt: new Date() },
  });
}

module.exports = {
  deliverNotification,
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  toClientShape,
};
