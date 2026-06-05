const prisma = require('../utils/prisma');
const { USER_SELECT } = require('../utils/userSelect');

// List all active, non-deleted users with optional filters
async function listUsers({ search, department, status } = {}) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      ...(department && { department }),
      ...(status && { status }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { department: { contains: search, mode: 'insensitive' } },
        ],
      }),
    },
    select: USER_SELECT,
    orderBy: { name: 'asc' },
  });
}

// Get single user by ID
async function getUserById(id) {
  return prisma.user.findFirst({
    where: { id: Number(id), isActive: true, deletedAt: null },
    select: USER_SELECT,
  });
}

// Update name, department, bio, avatar
async function updateProfile(userId, { name, department, bio, avatar }) {
  const data = {
    ...(name !== undefined && { name }),
    ...(department !== undefined && { department }),
    ...(bio !== undefined && { bio }),
    ...(avatar !== undefined && { avatar }),
  };

  if (Object.keys(data).length === 0) {
    return getUserById(userId);
  }

  return prisma.user.update({
    where: { id: Number(userId) },
    data,
    select: USER_SELECT,
  });
}

// Update presence status
async function updateStatus(userId, status) {
  return prisma.user.update({
    where: { id: Number(userId) },
    data: { status },
    select: USER_SELECT,
  });
}

// Update notification preferences
async function updateNotificationPrefs(userId, prefs) {
  const allowed = [
    'prefTaskAssigned',
    'prefMeetingInvite',
    'prefAnnouncement',
    'prefChatMention',
    'prefCallMissed',
  ];
  const data = {};
  allowed.forEach((key) => {
    if (prefs[key] !== undefined) data[key] = Boolean(prefs[key]);
  });

  if (Object.keys(data).length === 0) {
    return getUserById(userId);
  }

  return prisma.user.update({
    where: { id: Number(userId) },
    data,
    select: USER_SELECT,
  });
}

module.exports = {
  listUsers,
  getUserById,
  updateProfile,
  updateStatus,
  updateNotificationPrefs,
};
