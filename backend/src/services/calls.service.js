const crypto = require('crypto');
const prisma = require('../utils/prisma');

const RING_TIMEOUT_MS = 60_000;
const STALE_SESSION_MS = 45_000;

/** @type {Map<string, object>} */
const activeSessions = new Map();

/** @type {Map<string, NodeJS.Timeout>} */
const ringTimers = new Map();

function getPeerUserId(session, userId) {
  const uid = Number(userId);
  if (Number(session.initiatorId) === uid) return session.receiverId;
  if (Number(session.receiverId) === uid) return session.initiatorId;
  return null;
}

async function assertCanCall(initiatorId, receiverId, workspaceId) {
  const initiator = Number(initiatorId);
  const receiver = Number(receiverId);
  const wsId = Number(workspaceId);

  if (!initiator || !receiver) {
    const error = new Error('Invalid user id');
    error.status = 400;
    throw error;
  }

  if (initiator === receiver) {
    const error = new Error('Cannot call yourself');
    error.status = 400;
    throw error;
  }

  if (!wsId) {
    const error = new Error('No active workspace');
    error.status = 400;
    throw error;
  }

  // Calls are workspace-scoped like every other resource — both parties
  // must be active members of the caller's active workspace, otherwise this
  // is a cross-tenant call attempt.
  const members = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: wsId,
      userId: { in: [initiator, receiver] },
      status: 'ACTIVE',
    },
    select: { userId: true },
  });

  if (members.length !== 2) {
    const error = new Error('Both users must belong to the same workspace to call each other');
    error.status = 403;
    throw error;
  }

  const users = await prisma.user.findMany({
    where: {
      id: { in: [initiator, receiver] },
      isActive: true,
      deletedAt: null,
    },
    select: { id: true, name: true, avatar: true },
  });

  if (users.length !== 2) {
    const error = new Error('One or both users are invalid');
    error.status = 400;
    throw error;
  }

  const caller = users.find((u) => u.id === initiator);
  const callee = users.find((u) => u.id === receiver);

  return { caller, callee };
}

function isUserInCall(userId) {
  const uid = Number(userId);
  for (const session of activeSessions.values()) {
    if (Number(session.initiatorId) === uid || Number(session.receiverId) === uid) {
      return true;
    }
  }
  return false;
}

function getSession(callSessionId) {
  return activeSessions.get(callSessionId) || null;
}

function getSessionForUser(userId) {
  const uid = Number(userId);
  for (const session of activeSessions.values()) {
    if (Number(session.initiatorId) === uid || Number(session.receiverId) === uid) {
      return session;
    }
  }
  return null;
}

function getSessionsForUsers(...userIds) {
  const ids = new Set(userIds.map(Number));
  return [...activeSessions.values()].filter(
    (session) => ids.has(session.initiatorId) || ids.has(session.receiverId)
  );
}

function clearRingTimer(callSessionId) {
  const timer = ringTimers.get(callSessionId);
  if (timer) {
    clearTimeout(timer);
    ringTimers.delete(callSessionId);
  }
}

function createSession(initiatorId, receiverId, workspaceId) {
  const callSessionId = crypto.randomUUID();
  const session = {
    callSessionId,
    initiatorId: Number(initiatorId),
    receiverId: Number(receiverId),
    workspaceId: Number(workspaceId),
    acceptedAt: null,
    startedAt: null,
    createdAt: new Date(),
  };
  activeSessions.set(callSessionId, session);
  return session;
}

function markSessionAccepted(callSessionId) {
  const session = activeSessions.get(callSessionId);
  if (!session) return null;
  session.acceptedAt = new Date();
  session.startedAt = session.acceptedAt;
  clearRingTimer(callSessionId);
  return session;
}

function endSession(callSessionId) {
  clearRingTimer(callSessionId);
  activeSessions.delete(callSessionId);
}

function purgeStaleSessionsForUsers(...userIds) {
  const ids = new Set(userIds.map(Number));
  const now = Date.now();
  for (const [sessionId, session] of [...activeSessions.entries()]) {
    if (session.acceptedAt) continue;
    const age = now - new Date(session.createdAt).getTime();
    if (age < STALE_SESSION_MS) continue;
    if (ids.has(session.initiatorId) || ids.has(session.receiverId)) {
      endSession(sessionId);
    }
  }
}

async function finalizeCall({ session, status, startedAt, endedAt }) {
  if (!session) return null;

  const ended = endedAt || new Date();
  const started = startedAt || session.startedAt || session.createdAt;
  const durationSeconds = Math.max(
    0,
    Math.floor((ended.getTime() - new Date(started).getTime()) / 1000)
  );

  const callLog = await prisma.callLog.create({
    data: {
      initiatorId: session.initiatorId,
      receiverId: session.receiverId,
      workspaceId: session.workspaceId,
      startedAt: status === 'COMPLETED' ? started : null,
      endedAt: ended,
      duration: status === 'COMPLETED' ? durationSeconds : null,
      status,
    },
  });

  endSession(session.callSessionId);
  return callLog;
}

function scheduleRingTimeout(callSessionId, onTimeout) {
  clearRingTimer(callSessionId);
  const timer = setTimeout(() => {
    ringTimers.delete(callSessionId);
    onTimeout(callSessionId);
  }, RING_TIMEOUT_MS);
  ringTimers.set(callSessionId, timer);
}

async function listRecentCalls(userId, workspaceId, limit = 10) {
  const uid = Number(userId);
  const take = Math.min(Math.max(Number(limit) || 10, 1), 50);

  const logs = await prisma.callLog.findMany({
    where: {
      workspaceId: Number(workspaceId),
      OR: [{ initiatorId: uid }, { receiverId: uid }],
    },
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      initiator: { select: { id: true, name: true, avatar: true } },
      receiver: { select: { id: true, name: true, avatar: true } },
    },
  });

  return logs.map((log) => ({
    id: log.id,
    status: log.status,
    duration: log.duration,
    startedAt: log.startedAt,
    endedAt: log.endedAt,
    createdAt: log.createdAt,
    initiator: log.initiator,
    receiver: log.receiver,
    peer: Number(log.initiatorId) === uid ? log.receiver : log.initiator,
    direction: Number(log.initiatorId) === uid ? 'outgoing' : 'incoming',
  }));
}

function parseTurnUrls() {
  const urlsRaw = process.env.TURN_URLS?.trim();
  if (urlsRaw) {
    const parsed = urlsRaw.split(',').map((url) => url.trim()).filter(Boolean);
    if (parsed.length > 0) return parsed;
  }

  const single = process.env.TURN_URL?.trim();
  return single ? [single] : [];
}

function getIceConfig() {
  const stunUrl = process.env.STUN_URL || 'stun:stun.l.google.com:19302';
  const iceServers = [{ urls: stunUrl }];

  const turnUrls = parseTurnUrls();
  const turnUsername = process.env.TURN_USERNAME?.trim();
  const turnCredential = process.env.TURN_CREDENTIAL?.trim();
  const turnConfigured = turnUrls.length > 0 && Boolean(turnUsername && turnCredential);

  if (turnConfigured) {
    iceServers.push({
      urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
      username: turnUsername,
      credential: turnCredential,
    });
  } else if (process.env.NODE_ENV === 'production') {
    console.warn(
      '[calls] TURN not configured (TURN_URLS/TURN_USERNAME/TURN_CREDENTIAL) — cellular phone-to-phone calls may fail.'
    );
  }

  return { iceServers, turnConfigured };
}

module.exports = {
  RING_TIMEOUT_MS,
  STALE_SESSION_MS,
  activeSessions,
  assertCanCall,
  isUserInCall,
  getSession,
  getSessionForUser,
  getSessionsForUsers,
  getPeerUserId,
  createSession,
  markSessionAccepted,
  endSession,
  purgeStaleSessionsForUsers,
  finalizeCall,
  scheduleRingTimeout,
  clearRingTimer,
  listRecentCalls,
  getIceConfig,
};
