const callsService = require('../services/calls.service');
const channelsService = require('../services/channels.service');
const { notifyCallMissed, notifyCallDeclined } = require('../services/notification.service');
const presenceService = require('../services/presence.service');

const DISCONNECT_GRACE_MS = 5000;

/** @type {Map<number, NodeJS.Timeout>} */
const disconnectGraceTimers = new Map();

function emitToUser(io, userId, event, payload) {
  io.to(`user:${userId}`).emit(event, payload);
}

function relayToPeer(io, session, fromUserId, event, payload) {
  const peerId = callsService.getPeerUserId(session, fromUserId);
  if (peerId) {
    emitToUser(io, peerId, event, payload);
  }
}

async function postCallEventIfPresent(io, callLog, workspaceId) {
  if (!callLog) return;
  try {
    await channelsService.postCallEventToDm(io, callLog, workspaceId);
  } catch (err) {
    console.error('[calls] postCallEventToDm error:', err.message);
  }
}

async function handleRingTimeout(io, callSessionId) {
  const session = callsService.getSession(callSessionId);
  if (!session || session.acceptedAt) return;

  const callLog = await callsService.finalizeCall({
    session,
    status: 'MISSED',
    endedAt: new Date(),
  });

  emitToUser(io, session.initiatorId, 'call_end', {
    callSessionId,
    status: 'MISSED',
  });
  emitToUser(io, session.receiverId, 'call_end', {
    callSessionId,
    status: 'MISSED',
  });

  await notifyCallMissed(io, {
    calleeId: session.receiverId,
    callerId: session.initiatorId,
    callLogId: callLog?.id,
    workspaceId: session.workspaceId,
  });

  await postCallEventIfPresent(io, callLog, session.workspaceId);
}

async function releaseOrphanSessionsForUsers(io, ...userIds) {
  const sessions = callsService.getSessionsForUsers(...userIds);
  for (const session of sessions) {
    if (!callsService.getSession(session.callSessionId)) continue;

    const status = session.acceptedAt ? 'COMPLETED' : 'MISSED';
    const callLog = await callsService.finalizeCall({
      session,
      status,
      startedAt: session.startedAt,
      endedAt: new Date(),
    });

    emitToUser(io, session.initiatorId, 'call_end', {
      callSessionId: session.callSessionId,
      status,
    });
    emitToUser(io, session.receiverId, 'call_end', {
      callSessionId: session.callSessionId,
      status,
    });

    await postCallEventIfPresent(io, callLog, session.workspaceId);
  }
}

function scheduleCallDisconnectGrace(io, userId) {
  const uid = Number(userId);
  if (!uid) return;

  if (presenceService.getSocketIdsForUser(uid).length > 0) {
    return;
  }

  const existing = disconnectGraceTimers.get(uid);
  if (existing) {
    clearTimeout(existing);
  }

  const timer = setTimeout(() => {
    disconnectGraceTimers.delete(uid);
    if (presenceService.getSocketIdsForUser(uid).length > 0) {
      return;
    }
    handleUserDisconnect(io, uid).catch((err) => {
      console.error('[calls] disconnect grace cleanup error:', err.message);
    });
  }, DISCONNECT_GRACE_MS);

  disconnectGraceTimers.set(uid, timer);
}

function registerCallHandlers(io, socket) {
  const userId = socket.user.userId;

  socket.on('call_initiate', async ({ receiverId }) => {
    try {
      const receiver = Number(receiverId);
      callsService.purgeStaleSessionsForUsers(userId, receiver);
      await releaseOrphanSessionsForUsers(io, userId, receiver);

      if (callsService.isUserInCall(userId)) {
        return socket.emit('call_error', { error: 'You are already in a call' });
      }

      if (callsService.isUserInCall(receiver)) {
        return socket.emit('call_busy', { receiverId: receiver });
      }

      const { caller, callee } = await callsService.assertCanCall(
        userId,
        receiver,
        socket.user.activeWorkspaceId
      );
      const session = callsService.createSession(userId, receiver, socket.user.activeWorkspaceId);

      emitToUser(io, session.receiverId, 'call_incoming', {
        callSessionId: session.callSessionId,
        caller: {
          id: caller.id,
          name: caller.name,
          avatar: caller.avatar,
        },
      });

      socket.emit('call_initiated', {
        callSessionId: session.callSessionId,
        receiver: {
          id: callee.id,
          name: callee.name,
          avatar: callee.avatar,
        },
      });

      callsService.scheduleRingTimeout(session.callSessionId, (callSessionId) => {
        handleRingTimeout(io, callSessionId).catch((err) => {
          console.error('[calls] ring timeout error:', err.message);
        });
      });
    } catch (error) {
      socket.emit('call_error', { error: error.message || 'Failed to initiate call' });
    }
  });

  socket.on('call_accept', ({ callSessionId }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) {
      return socket.emit('call_error', { error: 'Call session not found' });
    }
    if (Number(session.receiverId) !== Number(userId)) {
      return socket.emit('call_error', { error: 'Forbidden' });
    }
    if (session.acceptedAt) {
      return socket.emit('call_error', { error: 'Call already accepted' });
    }

    callsService.markSessionAccepted(callSessionId);
    emitToUser(io, session.initiatorId, 'call_accepted', { callSessionId });
    socket.emit('call_accepted', { callSessionId });
  });

  socket.on('call_offer', ({ callSessionId, sdp }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (
      Number(session.initiatorId) !== Number(userId) &&
      Number(session.receiverId) !== Number(userId)
    ) {
      return;
    }
    relayToPeer(io, session, userId, 'call_offer', { callSessionId, sdp });
  });

  socket.on('call_answer', ({ callSessionId, sdp }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (
      Number(session.initiatorId) !== Number(userId) &&
      Number(session.receiverId) !== Number(userId)
    ) {
      return;
    }
    relayToPeer(io, session, userId, 'call_answer', { callSessionId, sdp });
  });

  socket.on('call_ice_candidate', ({ callSessionId, candidate }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (
      Number(session.initiatorId) !== Number(userId) &&
      Number(session.receiverId) !== Number(userId)
    ) {
      return;
    }
    relayToPeer(io, session, userId, 'call_ice_candidate', { callSessionId, candidate });
  });

  socket.on('call_decline', async ({ callSessionId }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (Number(session.receiverId) !== Number(userId)) {
      return socket.emit('call_error', { error: 'Forbidden' });
    }

    const callLog = await callsService.finalizeCall({ session, status: 'DECLINED', endedAt: new Date() });
    await postCallEventIfPresent(io, callLog, session.workspaceId);
    await notifyCallDeclined(io, {
      callerId: session.initiatorId,
      calleeId: session.receiverId,
      callLogId: callLog?.id,
      workspaceId: session.workspaceId,
    });
    emitToUser(io, session.initiatorId, 'call_end', {
      callSessionId,
      status: 'DECLINED',
    });
  });

  socket.on('call_cancel', async ({ callSessionId }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (Number(session.initiatorId) !== Number(userId)) {
      return socket.emit('call_error', { error: 'Forbidden' });
    }
    if (session.acceptedAt) {
      return socket.emit('call_error', { error: 'Call already accepted' });
    }

    const callLog = await callsService.finalizeCall({
      session,
      status: 'MISSED',
      endedAt: new Date(),
    });

    emitToUser(io, session.receiverId, 'call_end', {
      callSessionId,
      status: 'MISSED',
    });

    await notifyCallMissed(io, {
      calleeId: session.receiverId,
      callerId: session.initiatorId,
      callLogId: callLog?.id,
      workspaceId: session.workspaceId,
    });

    await postCallEventIfPresent(io, callLog, session.workspaceId);
  });

  socket.on('call_end', async ({ callSessionId }, ack) => {
    const finish = (payload) => {
      if (typeof ack === 'function') ack(payload);
    };

    try {
      const session = callsService.getSession(callSessionId);
      if (!session) {
        finish({ success: true, alreadyEnded: true });
        return;
      }
      if (
        Number(session.initiatorId) !== Number(userId) &&
        Number(session.receiverId) !== Number(userId)
      ) {
        finish({ success: false, error: 'Forbidden' });
        return;
      }

      const status = session.acceptedAt ? 'COMPLETED' : 'MISSED';
      const callLog = await callsService.finalizeCall({
        session,
        status,
        startedAt: session.startedAt,
        endedAt: new Date(),
      });

      await postCallEventIfPresent(io, callLog, session.workspaceId);

      relayToPeer(io, session, userId, 'call_end', { callSessionId, status });
      finish({ success: true });
    } catch (error) {
      finish({ success: false, error: error.message || 'Failed to end call' });
    }
  });

  socket.on('call_retry_request', ({ callSessionId }) => {
    const session = callsService.getSession(callSessionId);
    if (!session) return;
    if (Number(session.receiverId) !== Number(userId)) return;
    relayToPeer(io, session, userId, 'call_retry_request', { callSessionId });
  });
}

async function handleUserDisconnect(io, userId) {
  if (!callsService.isUserInCall(userId)) return;

  const session = callsService.getSessionForUser(userId);
  if (!session) return;

  const peerId = callsService.getPeerUserId(session, userId);
  const status = session.acceptedAt ? 'FAILED' : 'MISSED';

  const callLog = await callsService.finalizeCall({
    session,
    status,
    startedAt: session.startedAt,
    endedAt: new Date(),
  });

  if (peerId) {
    emitToUser(io, peerId, 'call_end', {
      callSessionId: session.callSessionId,
      status,
    });
  }

  if (status === 'MISSED' && Number(userId) === Number(session.initiatorId)) {
    await notifyCallMissed(io, {
      calleeId: session.receiverId,
      callerId: session.initiatorId,
      callLogId: callLog?.id,
      workspaceId: session.workspaceId,
    });
  }

  await postCallEventIfPresent(io, callLog, session.workspaceId);
}

module.exports = { registerCallHandlers, handleUserDisconnect, scheduleCallDisconnectGrace };
