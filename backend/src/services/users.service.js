const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { PROFILE_SELECT, composeUserWithMembership } = require('../utils/userSelect');
const { provisionUser, joinAnnouncementChannel } = require('../utils/userProvisioning');
const emailTokenService = require('./emailToken.service');
const { sendInviteEmail, buildInviteUrl } = require('./email.service');

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

// List active workspace members (directory), scoped to one workspace.
async function listUsers(workspaceId, { search, department, status } = {}) {
  const searchClause = search
    ? {
        OR: [
          { department: { contains: search, mode: 'insensitive' } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      }
    : {};

  const memberships = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: Number(workspaceId),
      status: { not: 'SUSPENDED' },
      ...(department && { department: { equals: department, mode: 'insensitive' } }),
      user: {
        isActive: true,
        deletedAt: null,
        ...(status && { status }),
      },
      ...searchClause,
    },
    select: { role: true, department: true, user: { select: PROFILE_SELECT } },
    orderBy: { user: { name: 'asc' } },
  });

  return memberships.map((m) => composeUserWithMembership(m.user, m));
}

// Get a single member by id, scoped to one workspace.
async function getUserById(id, workspaceId) {
  const membership = await prisma.workspaceMember.findFirst({
    where: {
      workspaceId: Number(workspaceId),
      userId: Number(id),
      status: { not: 'SUSPENDED' },
      user: { isActive: true, deletedAt: null },
    },
    select: { role: true, department: true, user: { select: PROFILE_SELECT } },
  });

  if (!membership) return null;
  return composeUserWithMembership(membership.user, membership);
}

// Update name/bio/avatar (User-level) and/or department (per-workspace,
// on the caller's WorkspaceMember row for the given workspace).
async function updateProfile(userId, workspaceId, { name, department, bio, avatar }) {
  const userData = {
    ...(name !== undefined && { name }),
    ...(bio !== undefined && { bio }),
    ...(avatar !== undefined && { avatar }),
  };

  const writes = [];
  if (Object.keys(userData).length > 0) {
    writes.push(prisma.user.update({ where: { id: Number(userId) }, data: userData }));
  }
  if (department !== undefined) {
    writes.push(
      prisma.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: Number(workspaceId), userId: Number(userId) } },
        data: { department },
      })
    );
  }

  if (writes.length > 0) {
    await Promise.all(writes);
  }

  return getUserById(userId, workspaceId);
}

// Update notification preferences (User-level, unaffected by workspaces).
async function updateNotificationPrefs(userId, workspaceId, prefs) {
  const allowed = [
    'prefTaskAssigned',
    'prefMeetingInvite',
    'prefAnnouncement',
    'prefChatMention',
    'prefCallMissed',
    'prefDirectMessage',
  ];
  const data = {};
  allowed.forEach((key) => {
    if (prefs[key] !== undefined) data[key] = Boolean(prefs[key]);
  });

  if (Object.keys(data).length > 0) {
    await prisma.user.update({ where: { id: Number(userId) }, data });
  }

  return getUserById(userId, workspaceId);
}

// Admin directory listing, scoped to one workspace.
async function listUsersAdmin(workspaceId, { search, includeInactive } = {}) {
  const searchClause = search
    ? {
        OR: [
          { department: { contains: search, mode: 'insensitive' } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      }
    : {};

  const memberships = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: Number(workspaceId),
      ...(!includeInactive && { status: { not: 'SUSPENDED' } }),
      user: { deletedAt: null },
      ...searchClause,
    },
    select: { role: true, department: true, status: true, user: { select: PROFILE_SELECT } },
    orderBy: { user: { name: 'asc' } },
  });

  return memberships.map((m) => ({
    ...composeUserWithMembership(m.user, m),
    membershipStatus: m.status,
  }));
}

// Invites an email to a specific workspace (WorkspaceInvite, not a User
// row — see decision #4 in the pivot plan). Idempotent resend: replaces any
// prior unaccepted invite for the same email+workspace.
async function inviteUser(actorId, workspaceId, { name, email, role, department }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const [actor, workspace, existingMembership] = await Promise.all([
    prisma.user.findFirst({ where: { id: Number(actorId), deletedAt: null }, select: { name: true } }),
    prisma.workspace.findUnique({ where: { id: Number(workspaceId) }, select: { name: true } }),
    prisma.workspaceMember.findFirst({
      where: {
        workspaceId: Number(workspaceId),
        status: 'ACTIVE',
        user: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      },
    }),
  ]);

  if (existingMembership) {
    const error = new Error('This person is already a member of this workspace');
    error.status = 409;
    throw error;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = emailTokenService.hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  await prisma.workspaceInvite.deleteMany({
    where: { workspaceId: Number(workspaceId), email: normalizedEmail, acceptedAt: null },
  });

  const invite = await prisma.workspaceInvite.create({
    data: {
      workspaceId: Number(workspaceId),
      email: normalizedEmail,
      role,
      department: department || null,
      invitedBy: Number(actorId),
      tokenHash,
      expiresAt,
    },
  });

  await sendInviteEmail(
    { name, email: normalizedEmail },
    rawToken,
    actor?.name || 'An admin',
    workspace?.name
  );

  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    department: invite.department,
    expiresAt: invite.expiresAt,
    // Only ever available at creation time — tokenHash is one-way, so this
    // can't be reconstructed later. Lets the admin manually share the link
    // as a fallback if the invite email doesn't arrive.
    inviteUrl: buildInviteUrl(rawToken),
  };
}

// Pending invites for a workspace — accepted/revoked ones excluded, expired
// ones marked so the UI can distinguish "waiting" from "needs a resend".
async function listInvites(workspaceId) {
  const invites = await prisma.workspaceInvite.findMany({
    where: { workspaceId: Number(workspaceId), acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, email: true, role: true, department: true, expiresAt: true, createdAt: true },
  });

  const now = new Date();
  return invites.map((invite) => ({ ...invite, isExpired: invite.expiresAt < now }));
}

async function revokeInvite(actorId, workspaceId, inviteId) {
  const invite = await prisma.workspaceInvite.findFirst({
    where: { id: Number(inviteId), workspaceId: Number(workspaceId), acceptedAt: null, revokedAt: null },
  });

  if (!invite) {
    const error = new Error('Invite not found');
    error.status = 404;
    throw error;
  }

  await prisma.workspaceInvite.update({
    where: { id: invite.id },
    data: { revokedAt: new Date() },
  });

  return { id: invite.id, revoked: true };
}

// Strict server-side contract (decision #4) — never lets an arbitrary
// logged-in account attach itself to a workspace just because it happened
// to be the active session when an invite link was clicked.
async function acceptInvite({ token, name, password }, authenticatedUserId) {
  const tokenHash = emailTokenService.hashToken(token);

  const invite = await prisma.workspaceInvite.findFirst({
    where: { tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
  });

  if (!invite) {
    const error = new Error('Invalid or expired invite');
    error.status = 400;
    throw error;
  }

  const existingUser = await prisma.user.findUnique({ where: { email: invite.email } });

  if (!existingUser) {
    if (!name || !password) {
      const error = new Error('Name and password are required to accept this invite');
      error.status = 400;
      error.needsAccount = true;
      throw error;
    }

    const result = await prisma.$transaction(async (tx) => {
      const user = await provisionUser({ name, email: invite.email, password }, tx);
      const membership = await tx.workspaceMember.create({
        data: {
          workspaceId: invite.workspaceId,
          userId: user.id,
          role: invite.role,
          department: invite.department,
          status: 'ACTIVE',
        },
      });
      await tx.workspaceInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
      await joinAnnouncementChannel(user.id, invite.workspaceId, tx);
      return { user, membership };
    });

    return {
      requiresLogin: false,
      user: composeUserWithMembership(result.user, result.membership),
      workspaceId: invite.workspaceId,
    };
  }

  if (!authenticatedUserId) {
    return { requiresLogin: true, email: invite.email };
  }

  if (Number(authenticatedUserId) !== existingUser.id) {
    const error = new Error(
      'This invite is for a different account. Log in as the invited email to accept it.'
    );
    error.status = 403;
    throw error;
  }

  const membership = await prisma.$transaction(async (tx) => {
    const created = await tx.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId: existingUser.id } },
      update: { role: invite.role, department: invite.department, status: 'ACTIVE' },
      create: {
        workspaceId: invite.workspaceId,
        userId: existingUser.id,
        role: invite.role,
        department: invite.department,
        status: 'ACTIVE',
      },
    });
    await tx.workspaceInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    await joinAnnouncementChannel(existingUser.id, invite.workspaceId, tx);
    return created;
  });

  const profile = await prisma.user.findFirst({
    where: { id: existingUser.id },
    select: PROFILE_SELECT,
  });

  return {
    requiresLogin: false,
    user: composeUserWithMembership(profile, membership),
    workspaceId: invite.workspaceId,
  };
}

function assertNotSelf(actorId, targetId, message) {
  if (Number(actorId) === Number(targetId)) {
    const error = new Error(message);
    error.status = 400;
    throw error;
  }
}

// Scoped to one workspace's WorkspaceMember row — an admin can only ever
// touch members of their own workspace (closes the pre-pivot bug where this
// took an unscoped global user id). Role/department/status live on the
// membership now, not on User.
async function adminUpdateUser(actorId, workspaceId, targetId, patch) {
  assertNotSelf(actorId, targetId, 'Cannot modify your own account via admin endpoints');

  const status = patch.status;

  if (status === 'SUSPENDED') {
    assertNotSelf(actorId, targetId, 'Cannot deactivate your own account');
  }

  return prisma.$transaction(async (tx) => {
    const targetMembership = await tx.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: Number(workspaceId), userId: Number(targetId) } },
    });

    if (!targetMembership) {
      const error = new Error('User not found in this workspace');
      error.status = 404;
      throw error;
    }

    const data = {};
    if (patch.role !== undefined) data.role = patch.role;
    if (patch.department !== undefined) data.department = patch.department;
    if (status !== undefined) data.status = status;

    const willRemoveAdmin =
      (data.role && data.role !== 'ADMIN' && targetMembership.role === 'ADMIN') ||
      (data.status === 'SUSPENDED' && targetMembership.role === 'ADMIN');

    if (willRemoveAdmin) {
      const adminCount = await tx.workspaceMember.count({
        where: { workspaceId: Number(workspaceId), role: 'ADMIN', status: 'ACTIVE' },
      });
      if (adminCount <= 1) {
        const error = new Error('Cannot remove the last active admin');
        error.status = 400;
        throw error;
      }
    }

    const updatedMembership =
      Object.keys(data).length > 0
        ? await tx.workspaceMember.update({
            where: { workspaceId_userId: { workspaceId: Number(workspaceId), userId: Number(targetId) } },
            data,
          })
        : targetMembership;

    const user = await tx.user.findFirst({ where: { id: Number(targetId) }, select: PROFILE_SELECT });
    return { ...composeUserWithMembership(user, updatedMembership), membershipStatus: updatedMembership.status };
  });
}

module.exports = {
  listUsers,
  getUserById,
  updateProfile,
  updateNotificationPrefs,
  listUsersAdmin,
  inviteUser,
  listInvites,
  revokeInvite,
  acceptInvite,
  adminUpdateUser,
};
