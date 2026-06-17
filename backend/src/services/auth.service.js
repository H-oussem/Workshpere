const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { USER_SELECT } = require('../utils/userSelect');
const { provisionUser, joinAnnouncementChannel } = require('../utils/userProvisioning');
const emailTokenService = require('./emailToken.service');
const { sendPasswordResetEmail } = require('./email.service');

async function registerUser(name, email, password, role, department) {
  return provisionUser({ name, email, password, role, department });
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

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
    select: USER_SELECT,
  });

  return updatedUser;
}

function generateToken(userId, role) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error('JWT_SECRET is not configured');
    error.statusCode = 500;
    throw error;
  }

  const expiresIn = process.env.JWT_EXPIRES_IN?.trim() || '24h';

  return jwt.sign({ userId, role }, secret, { expiresIn });
}

function generateSocketToken(userId, role) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error('JWT_SECRET is not configured');
    error.statusCode = 500;
    throw error;
  }

  return jwt.sign({ userId, role, purpose: 'socket' }, secret, { expiresIn: '60s' });
}

async function getUserById(userId) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: USER_SELECT,
  });

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return user;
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

async function resetPasswordWithToken(rawToken, newPassword) {
  const { userId, type } = await emailTokenService.consumeToken(rawToken);
  const hashedPassword = await bcrypt.hash(newPassword, 12);

  if (type === 'RESET') {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
      select: USER_SELECT,
    });
    return { type, user };
  }

  if (type === 'INVITE') {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        isActive: true,
      },
      select: USER_SELECT,
    });
    await joinAnnouncementChannel(userId);
    return { type, user };
  }

  const error = new Error('Invalid or expired token');
  error.statusCode = 400;
  throw error;
}

module.exports = {
  registerUser,
  loginUser,
  generateToken,
  generateSocketToken,
  getUserById,
  changePassword,
  requestPasswordReset,
  validateResetToken,
  resetPasswordWithToken,
};
