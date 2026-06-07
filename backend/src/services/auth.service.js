const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { USER_SELECT } = require('../utils/userSelect');

async function registerUser(name, email, password, role) {
  const hashedPassword = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: { name, email, password: hashedPassword, role },
    select: USER_SELECT,
  });

  const { syncAnnouncementMembers } = require('./channels.service');
  const announcementChannel = await prisma.channel.findFirst({
    where: { type: 'ANNOUNCEMENT', deletedAt: null },
  });
  if (announcementChannel) {
    await prisma.channelMember.create({
      data: { channelId: announcementChannel.id, userId: user.id },
    }).catch(() => {}); // Skip if already a member
  }

  return user;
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
  return jwt.sign({ userId, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });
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

module.exports = {
  registerUser,
  loginUser,
  generateToken,
  getUserById,
};
