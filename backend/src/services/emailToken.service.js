const crypto = require('crypto');
const prisma = require('../utils/prisma');

const TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

async function createToken(userId, type) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.emailToken.deleteMany({
    where: {
      userId: Number(userId),
      type,
      usedAt: null,
    },
  });

  await prisma.emailToken.create({
    data: {
      userId: Number(userId),
      type,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

async function consumeToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const result = await prisma.emailToken.updateMany({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    data: { usedAt: now },
  });

  if (result.count === 0) {
    const error = new Error('Invalid or expired token');
    error.statusCode = 400;
    throw error;
  }

  const token = await prisma.emailToken.findFirst({
    where: { tokenHash },
    select: { userId: true, type: true },
  });

  return { userId: token.userId, type: token.type };
}

async function validateToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const token = await prisma.emailToken.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    select: {
      type: true,
      user: {
        select: { email: true },
      },
    },
  });

  if (!token) {
    const error = new Error('Invalid or expired token');
    error.statusCode = 400;
    throw error;
  }

  return { type: token.type, email: token.user.email };
}

module.exports = {
  createToken,
  consumeToken,
  validateToken,
  hashToken,
};
