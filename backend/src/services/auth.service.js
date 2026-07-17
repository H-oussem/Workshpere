const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { PROFILE_SELECT, composeUserWithMembership } = require('../utils/userSelect');
const { provisionUser } = require('../utils/userProvisioning');
const { createWorkspaceAnnouncementChannel, createGroupChannel } = require('./channels.service');
const { createProject } = require('./projects.service');
const emailTokenService = require('./emailToken.service');
const { sendPasswordResetEmail } = require('./email.service');

const DEFAULT_DEPARTMENTS = ['Engineering', 'Product', 'Operations', 'Growth'];

// Shared by registerUser (new user + new workspace) and
// createAdditionalWorkspace (existing user + another new workspace) — always
// makes the given user that workspace's founding ADMIN, atomically.
async function createWorkspaceForUser(tx, userId, workspaceName) {
  const cleanName = String(workspaceName || '').trim();
  if (!cleanName || cleanName.length > 100) {
    const error = new Error('Workspace name must be 1–100 characters');
    error.statusCode = 400;
    throw error;
  }

  const workspace = await tx.workspace.create({
    data: { name: cleanName, departments: DEFAULT_DEPARTMENTS },
  });
  await tx.workspaceMember.create({
    data: { workspaceId: workspace.id, userId, role: 'ADMIN', status: 'ACTIVE' },
  });
  await createWorkspaceAnnouncementChannel(tx, workspace.id, userId);

  return workspace;
}

// Optional starter content for a brand-new workspace. Not part of the atomic
// signup transaction below — createGroupChannel/createProject each open their
// own internal transaction, so they can't participate in an outer one without
// duplicating them as transaction-aware variants. Run as best-effort follow-ups
// once the workspace genuinely exists: a failure here never undoes the account.
async function seedWorkspaceTemplate(template, userId, workspaceId) {
  if (!template || template === 'solo') return;

  try {
    if (template === 'software') {
      await createGroupChannel(userId, { name: 'general', memberIds: [] }, workspaceId);
      await createGroupChannel(userId, { name: 'random', memberIds: [] }, workspaceId);
      await createProject(
        userId,
        'ADMIN',
        { name: 'First Sprint', description: 'Your team\'s first project — add tasks to get started.' },
        workspaceId
      );
    } else if (template === 'marketing') {
      await createGroupChannel(userId, { name: 'general', memberIds: [] }, workspaceId);
      await createProject(
        userId,
        'ADMIN',
        { name: 'Campaign Launch', description: 'Plan and track your first campaign.' },
        workspaceId
      );
    }
  } catch (err) {
    console.error('[signup] template seeding failed', { workspaceId, template, err });
  }
}

// Anonymous signup — always creates a brand-new workspace with the
// signer-upper as its first ADMIN. If the email already has an account,
// this rejects rather than silently reusing it (they should log in and use
// "+ New workspace" instead — see decision #3 in the pivot plan).
async function registerUser({ name, email, password, workspaceName, template }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    const error = new Error(
      'An account with this email already exists. Log in, then create a new workspace from there.'
    );
    error.statusCode = 409;
    throw error;
  }

  const { user, workspace } = await prisma.$transaction(async (tx) => {
    const createdUser = await provisionUser({ name, email: normalizedEmail, password }, tx);
    const createdWorkspace = await createWorkspaceForUser(tx, createdUser.id, workspaceName);
    return { user: createdUser, workspace: createdWorkspace };
  });

  await seedWorkspaceTemplate(template, user.id, workspace.id);

  return {
    user: composeUserWithMembership(user, { role: 'ADMIN', department: null }),
    workspace: { id: workspace.id, name: workspace.name },
  };
}

// Authenticated user creating an ADDITIONAL workspace (not the anonymous
// signup path) — reachable from the workspace switcher's "+ New workspace".
async function createAdditionalWorkspace(userId, workspaceName) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: PROFILE_SELECT,
  });
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  const workspace = await prisma.$transaction((tx) => createWorkspaceForUser(tx, userId, workspaceName));

  return {
    user: composeUserWithMembership(user, { role: 'ADMIN', department: null }),
    workspace: { id: workspace.id, name: workspace.name },
  };
}

async function loginUser(email, password) {
  const user = await prisma.user.findFirst({
    where: { email, isActive: true, deletedAt: null },
  });

  if (!user) {
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLogin: new Date() } });

  const [profile, memberships] = await Promise.all([
    prisma.user.findFirst({ where: { id: user.id }, select: PROFILE_SELECT }),
    prisma.workspaceMember.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      select: { workspaceId: true, role: true, department: true, workspace: { select: { id: true, name: true } } },
      orderBy: { joinedAt: 'asc' },
    }),
  ]);

  return { profile, memberships };
}

function generateToken(userId, activeWorkspaceId, role) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error('JWT_SECRET is not configured');
    error.statusCode = 500;
    throw error;
  }

  const expiresIn = process.env.JWT_EXPIRES_IN?.trim() || '24h';
  const payload =
    activeWorkspaceId != null ? { userId, activeWorkspaceId, role } : { userId };

  return jwt.sign(payload, secret, { expiresIn });
}

function generateSocketToken(userId, activeWorkspaceId, role) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error('JWT_SECRET is not configured');
    error.statusCode = 500;
    throw error;
  }

  const payload =
    activeWorkspaceId != null
      ? { userId, activeWorkspaceId, role, purpose: 'socket' }
      : { userId, purpose: 'socket' };

  return jwt.sign(payload, secret, { expiresIn: '60s' });
}

async function getMyWorkspaces(userId) {
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId, status: 'ACTIVE' },
    select: { role: true, workspace: { select: { id: true, name: true } } },
    orderBy: { joinedAt: 'asc' },
  });

  return memberships.map((m) => ({ id: m.workspace.id, name: m.workspace.name, role: m.role }));
}

// Verifies the caller has an ACTIVE membership in the target workspace, then
// returns the composed user shape for that workspace so the route can
// re-sign the session cookie with the new activeWorkspaceId/role.
async function switchWorkspace(userId, workspaceId) {
  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: Number(workspaceId), userId } },
  });

  if (!membership || membership.status !== 'ACTIVE') {
    const error = new Error('You are not an active member of that workspace');
    error.statusCode = 403;
    throw error;
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: PROFILE_SELECT,
  });

  return composeUserWithMembership(user, membership);
}

async function getUserById(userId, workspaceId) {
  const [user, membership] = await Promise.all([
    prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: PROFILE_SELECT }),
    workspaceId
      ? prisma.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId: Number(workspaceId), userId } },
        })
      : Promise.resolve(null),
  ]);

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return composeUserWithMembership(user, membership);
}

async function changePassword(userId, currentPassword, newPassword) {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, password: true },
  });

  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) {
    const error = new Error('Current password is incorrect');
    error.status = 401;
    throw error;
  }

  if (currentPassword === newPassword) {
    const error = new Error('New password must be different from current password');
    error.status = 400;
    throw error;
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);

  await prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
  });
}

async function requestPasswordReset(email) {
  const normalizedEmail = String(email).trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: 'insensitive' },
      isActive: true,
      deletedAt: null,
    },
    select: { id: true, name: true, email: true },
  });

  if (!user) return;

  const rawToken = await emailTokenService.createToken(user.id, 'RESET');
  await sendPasswordResetEmail(user, rawToken);
}

async function validateResetToken(rawToken) {
  return emailTokenService.validateToken(rawToken);
}

// Only handles RESET tokens now — invite acceptance moved to
// users.service.js's acceptInvite (WorkspaceInvite-based, not EmailToken).
async function resetPasswordWithToken(rawToken, newPassword) {
  const { userId, type } = await emailTokenService.consumeToken(rawToken);

  if (type !== 'RESET') {
    const error = new Error('Invalid or expired token');
    error.statusCode = 400;
    throw error;
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
    select: PROFILE_SELECT,
  });

  return { type, user };
}

module.exports = {
  registerUser,
  createAdditionalWorkspace,
  loginUser,
  generateToken,
  generateSocketToken,
  getMyWorkspaces,
  switchWorkspace,
  getUserById,
  changePassword,
  requestPasswordReset,
  validateResetToken,
  resetPasswordWithToken,
};
