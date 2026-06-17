const prisma = require('../utils/prisma');
const { USER_SELECT } = require('../utils/userSelect');
const { provisionInvitedUser } = require('../utils/userProvisioning');
const emailTokenService = require('./emailToken.service');
const { sendInviteEmail } = require('./email.service');

// List all active, non-deleted users with optional filters
async function listUsers({ search, department, status } = {}) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      ...(department && {
        department: { equals: department, mode: 'insensitive' },
      }),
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

// Presence status changes live in presence.service.js (setUserStatus) —
// single write path that also broadcasts user_status_update.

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

async function listUsersAdmin({ search, includeInactive } = {}) {
  return prisma.user.findMany({
    where: {
      deletedAt: null,
      ...(!includeInactive && { isActive: true }),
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

async function inviteUser(actorId, { name, email, role, department }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const actor = await prisma.user.findFirst({
    where: { id: Number(actorId), deletedAt: null },
    select: { name: true },
  });

  const existing = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
  });

  if (existing) {
    if (existing.deletedAt) {
      const error = new Error('Email already in use');
      error.status = 409;
      throw error;
    }

    if (existing.isActive) {
      const error = new Error('Email already in use');
      error.status = 409;
      throw error;
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        role,
        isActive: false,
        ...(department !== undefined && { department }),
      },
      select: USER_SELECT,
    });

    const rawToken = await emailTokenService.createToken(updated.id, 'INVITE');
    await sendInviteEmail(updated, rawToken, actor?.name || 'An admin');
    return updated;
  }

  const user = await provisionInvitedUser({
    name,
    email: normalizedEmail,
    role,
    department,
  });

  const rawToken = await emailTokenService.createToken(user.id, 'INVITE');
  await sendInviteEmail(user, rawToken, actor?.name || 'An admin');
  return user;
}

function assertNotSelf(actorId, targetId, message) {
  if (Number(actorId) === Number(targetId)) {
    const error = new Error(message);
    error.status = 400;
    throw error;
  }
}

async function adminUpdateUser(actorId, targetId, patch) {
  assertNotSelf(actorId, targetId, 'Cannot modify your own account via admin endpoints');

  if (patch.isActive === false) {
    assertNotSelf(actorId, targetId, 'Cannot deactivate your own account');
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: Number(targetId), deletedAt: null },
      select: USER_SELECT,
    });

    if (!target) {
      const error = new Error('User not found');
      error.status = 404;
      throw error;
    }

    const data = {};
    if (patch.role !== undefined) data.role = patch.role;
    if (patch.department !== undefined) data.department = patch.department;
    if (patch.isActive !== undefined) data.isActive = Boolean(patch.isActive);

    const willRemoveAdmin =
      (data.role && data.role !== 'ADMIN' && target.role === 'ADMIN') ||
      (data.isActive === false && target.role === 'ADMIN');

    if (willRemoveAdmin) {
      const adminCount = await tx.user.count({
        where: { role: 'ADMIN', isActive: true, deletedAt: null },
      });
      if (adminCount <= 1) {
        const error = new Error('Cannot remove the last active admin');
        error.status = 400;
        throw error;
      }
    }

    if (Object.keys(data).length === 0) {
      return target;
    }

    return tx.user.update({
      where: { id: target.id },
      data,
      select: USER_SELECT,
    });
  });
}

module.exports = {
  listUsers,
  getUserById,
  updateProfile,
  updateNotificationPrefs,
  listUsersAdmin,
  inviteUser,
  adminUpdateUser,
};
