const prisma = require('../utils/prisma');
const { USER_SELECT } = require('../utils/userSelect');

const OFFLINE_GRACE_MS = Number(process.env.PRESENCE_OFFLINE_GRACE_MS) || 15_000;

/** @type {Map<number, Set<string>>} */
const connectionsByUser = new Map();

/** @type {Map<number, NodeJS.Timeout>} */
const offlineTimers = new Map();

function getConnectionSet(userId) {
  const uid = Number(userId);
  if (!connectionsByUser.has(uid)) {
    connectionsByUser.set(uid, new Set());
  }
  return connectionsByUser.get(uid);
}

function cancelOfflineTimer(userId) {
  const uid = Number(userId);
  const timer = offlineTimers.get(uid);
  if (timer) {
    clearTimeout(timer);
    offlineTimers.delete(uid);
  }
}

async function getUserStatus(userId) {
  const user = await prisma.user.findFirst({
    where: { id: Number(userId), isActive: true, deletedAt: null },
    select: { status: true },
  });
  return user?.status ?? 'OFFLINE';
}

async function setUserStatus(io, userId, status, { broadcast = true, workspaceId } = {}) {
  const uid = Number(userId);
  const user = await prisma.user.update({
    where: { id: uid },
    data: { status },
    select: USER_SELECT,
  });

  cancelOfflineTimer(uid);

  // Scoped to the workspace room, not a global io.emit() — presence updates
  // must never cross tenant boundaries. No workspaceId means the caller has
  // no workspace context (e.g. a logout racing an already-expired session),
  // so there's nothing safe to broadcast to.
  if (broadcast && io && workspaceId) {
    io.to(`workspace:${workspaceId}`).emit('user_status_update', { userId: uid, status });
  }

  return user;
}

function registerSocket(userId, socketId) {
  const uid = Number(userId);
  const set = getConnectionSet(uid);
  const isFirstConnection = set.size === 0;
  set.add(socketId);
  cancelOfflineTimer(uid);
  return { isFirstConnection };
}

function getSocketIdsForUser(userId) {
  const set = connectionsByUser.get(Number(userId));
  if (!set) return [];
  return [...set];
}

async function handleUserConnected(io, userId, workspaceId) {
  try {
    const uid = Number(userId);
    cancelOfflineTimer(uid);

    const current = await getUserStatus(uid);
    if (current === 'OFFLINE') {
      await setUserStatus(io, uid, 'AVAILABLE', { workspaceId });
    }
  } catch (err) {
    console.error('[presence] handleUserConnected failed:', err.message);
  }
}

async function handleUserDisconnected(io, userId, workspaceId) {
  try {
    const uid = Number(userId);
    const set = connectionsByUser.get(uid);
    if (set && set.size > 0) {
      return;
    }

    const current = await getUserStatus(uid);
    if (current !== 'OFFLINE') {
      await setUserStatus(io, uid, 'OFFLINE', { workspaceId });
    }
  } catch (err) {
    console.error('[presence] handleUserDisconnected failed:', err.message);
  }
}

async function markUserLoggedOut(io, userId, workspaceId) {
  try {
    const uid = Number(userId);
    cancelOfflineTimer(uid);
    connectionsByUser.delete(uid);
    await setUserStatus(io, uid, 'OFFLINE', { workspaceId });
  } catch (err) {
    console.error('[presence] markUserLoggedOut failed:', err.message);
  }
}

function trackDisconnection(io, userId, socketId, workspaceId) {
  try {
    const uid = Number(userId);
    const set = getConnectionSet(uid);
    set.delete(socketId);

    if (set.size === 0) {
      connectionsByUser.delete(uid);
    }

    cancelOfflineTimer(uid);

    const timer = setTimeout(async () => {
      offlineTimers.delete(uid);

      try {
        if (io && typeof io.in === 'function') {
          const sockets = await io.in(`user:${uid}`).fetchSockets();
          if (sockets.length > 0) {
            connectionsByUser.set(uid, new Set(sockets.map((s) => s.id)));
            return;
          }
        } else {
          const remaining = connectionsByUser.get(uid);
          if (remaining && remaining.size > 0) {
            return;
          }
        }

        connectionsByUser.delete(uid);
        await handleUserDisconnected(io, uid, workspaceId);
      } catch (err) {
        console.error('[presence] grace offline check failed:', err.message);
      }
    }, OFFLINE_GRACE_MS);

    offlineTimers.set(uid, timer);
  } catch (err) {
    console.error('[presence] trackDisconnection failed:', err.message);
  }
}

module.exports = {
  OFFLINE_GRACE_MS,
  setUserStatus,
  registerSocket,
  getSocketIdsForUser,
  trackDisconnection,
  handleUserConnected,
  handleUserDisconnected,
  markUserLoggedOut,
  _resetForTests() {
    connectionsByUser.clear();
    offlineTimers.forEach((timer) => clearTimeout(timer));
    offlineTimers.clear();
  },
  _getConnectionCount(userId) {
    return connectionsByUser.get(Number(userId))?.size ?? 0;
  },
};
