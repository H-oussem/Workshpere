import { io } from 'socket.io-client';
import * as authService from './auth.service';
import useAuthStore from '../store/authStore';
import useDirectoryStore from '../store/directoryStore';
import useMessagesStore from '../store/messagesStore';
import useProjectsStore from '../store/projectsStore';
import useSocketStore from '../store/socketStore';

let socket = null;
let listenersBound = false;
let callListenersBound = false;
let presenceListenersBound = false;
let pendingChannelJoinId = null;
let connectPromise = null;
let pendingCallHandlers = null;
const pendingIceCandidateEmits = [];

const CALL_EMIT_TIMEOUT_MS = 3000;
const CALL_SIGNAL_EMIT_TIMEOUT_MS = 15000;

async function emitWithRetry(emitFn, timeoutMs = CALL_EMIT_TIMEOUT_MS) {
  if (!socket) {
    throw new Error('Call server unreachable');
  }

  if (!socket.connected) {
    await waitForSocketConnected(socket, timeoutMs);
  }

  emitFn();
}

async function flushPendingIceCandidateEmits() {
  while (pendingIceCandidateEmits.length > 0 && socket?.connected) {
    const payload = pendingIceCandidateEmits[0];
    try {
      await emitWithRetry(() => {
        socket.emit('call_ice_candidate', payload);
      }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
      pendingIceCandidateEmits.shift();
    } catch {
      break;
    }
  }
}

export function waitForSocketConnected(sock, timeoutMs = 15000) {
  if (!sock) {
    return Promise.reject(new Error('Socket connect timeout'));
  }
  if (sock.connected) {
    return Promise.resolve(sock);
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Call server unreachable'));
    }, timeoutMs);

    function onConnect() {
      cleanup();
      resolve(sock);
    }

    function onError(err) {
      cleanup();
      reject(err);
    }

    function cleanup() {
      clearTimeout(timer);
      sock.off('connect', onConnect);
      sock.off('connect_error', onError);
    }

    sock.once('connect', onConnect);
    sock.once('connect_error', onError);
  });
}

function attachCallHandlers() {
  if (!socket || !pendingCallHandlers || callListenersBound) return;

  const handlers = pendingCallHandlers;
  socket.on('call_initiated', (payload) => handlers.onCallInitiated?.(payload));
  socket.on('call_incoming', (payload) => handlers.onCallIncoming?.(payload));
  socket.on('call_accepted', (payload) => handlers.onCallAccepted?.(payload));
  socket.on('call_offer', (payload) => handlers.onCallOffer?.(payload));
  socket.on('call_answer', (payload) => handlers.onCallAnswer?.(payload));
  socket.on('call_ice_candidate', (payload) => handlers.onCallIceCandidate?.(payload));
  socket.on('call_end', (payload) => handlers.onCallEnd?.(payload));
  socket.on('call_busy', (payload) => handlers.onCallBusy?.(payload));
  socket.on('call_error', (payload) => handlers.onCallError?.(payload));
  socket.on('call_retry_request', (payload) => handlers.onCallRetryRequest?.(payload));

  callListenersBound = true;
}

function usesSocketToken() {
  return !import.meta.env.DEV;
}

function getSocketUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  return apiUrl.replace(/\/api\/?$/, '');
}

async function fetchSocketAuthToken() {
  if (!usesSocketToken()) {
    return null;
  }
  return authService.getSocketToken();
}

function bindSocketLifecycle(sock) {
  const socketStore = useSocketStore.getState();

  sock.on('connect', () => {
    socketStore.setConnected();
    attachCallHandlers();
    flushPendingIceCandidateEmits().catch(() => {});
  });

  sock.on('disconnect', () => {
    socketStore.setDisconnected();
  });

  sock.on('connect_error', async (err) => {
    socketStore.setError(err.message);
    if (usesSocketToken() && err.message?.includes('Authentication')) {
      try {
        const token = await fetchSocketAuthToken();
        sock.auth = { token };
        sock.connect();
      } catch {
        useAuthStore.getState().checkAuth();
      }
    }
  });
}

async function handleReconnectAttempt() {
  if (!socket || !usesSocketToken()) return;
  try {
    const token = await fetchSocketAuthToken();
    socket.auth = { token };
  } catch (err) {
    useSocketStore.getState().setError(err.message || 'Failed to refresh socket token');
  }
}

function bindPresenceListeners(sock) {
  if (presenceListenersBound) return;

  sock.on('user_status_update', ({ userId, status }) => {
    const uid = Number(userId);
    useDirectoryStore.getState().updateUser({ id: uid, status });
    useMessagesStore.getState().updateMemberStatus(uid, status);
    useProjectsStore.getState().updateMemberStatus(uid, status);

    const self = useAuthStore.getState().user;
    if (self && Number(self.id) === uid) {
      useAuthStore.getState().setUser({ ...self, status });
    }
  });

  presenceListenersBound = true;
}

function flushChannelJoin(getActiveChannelId) {
  const channelId =
    pendingChannelJoinId != null ? pendingChannelJoinId : getActiveChannelId?.();

  if (channelId != null) {
    pendingChannelJoinId = null;
    emitChannelJoin(channelId);
  }
}

function bindStoreHandlers(sock, storeHandlers) {
  if (!storeHandlers || listenersBound) return;

  sock.on('channel_new', (channel) => {
    storeHandlers.onChannelNew(channel);
  });

  sock.on('message_new', (message) => {
    storeHandlers.onMessageNew(message);
  });

  sock.on('channel_read_update', (payload) => {
    storeHandlers.onChannelReadUpdate(payload);
  });

  sock.on('session_error', (err) => {
    storeHandlers.onSessionError(err);
  });

  sock.on('notification_receive', (notification) => {
    storeHandlers.onNotificationReceive?.(notification);
  });

  sock.on('message_pinned', (payload) => {
    storeHandlers.onMessagePinned?.(payload);
  });

  sock.on('message_edited', (payload) => {
    storeHandlers.onMessageEdited?.(payload);
  });

  sock.on('message_deleted', (payload) => {
    storeHandlers.onMessageDeleted?.(payload);
  });

  sock.on('message_reaction_updated', (payload) => {
    storeHandlers.onMessageReactionUpdated?.(payload);
  });

  sock.on('channel_member_added', (payload) => {
    storeHandlers.onChannelMemberAdded?.(payload);
  });

  sock.on('channel_member_removed', (payload) => {
    storeHandlers.onChannelMemberRemoved?.(payload);
  });

  sock.on('typing_update', (payload) => {
    storeHandlers.onTypingUpdate?.(payload);
  });

  sock.on('connect', () => {
    flushChannelJoin(storeHandlers.getActiveChannelId);
  });

  sock.on('reconnect', () => {
    flushChannelJoin(storeHandlers.getActiveChannelId);
  });

  listenersBound = true;
}

export async function connectSocket(storeHandlers) {
  if (socket?.connected) return socket;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    useSocketStore.getState().setConnecting();

    const options = {
      withCredentials: true,
      transports: ['polling', 'websocket'],
      autoConnect: true,
    };

    if (usesSocketToken()) {
      const token = await fetchSocketAuthToken();
      options.auth = { token };
    }

    if (!socket) {
      socket = io(getSocketUrl(), options);
      socket.io.on('reconnect_attempt', handleReconnectAttempt);
      bindSocketLifecycle(socket);
      bindPresenceListeners(socket);
      bindStoreHandlers(socket, storeHandlers);
      attachCallHandlers();
    } else {
      if (usesSocketToken()) {
        socket.auth = options.auth;
      }
      if (!socket.connected) {
        socket.connect();
      }
    }

    return socket;
  })();

  try {
    return await connectPromise;
  } finally {
    connectPromise = null;
  }
}

export function bindCallHandlers(handlers) {
  if (!handlers) return;
  pendingCallHandlers = handlers;
  attachCallHandlers();
}

export async function emitCallInitiate(receiverId) {
  await emitWithRetry(() => {
    socket.emit('call_initiate', { receiverId: Number(receiverId) });
  }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
}

export async function emitCallAccept(callSessionId) {
  await emitWithRetry(() => {
    socket.emit('call_accept', { callSessionId });
  }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
}

export async function emitCallOffer(callSessionId, sdp) {
  await emitWithRetry(() => {
    socket.emit('call_offer', { callSessionId, sdp });
  }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
}

export async function emitCallAnswer(callSessionId, sdp) {
  await emitWithRetry(() => {
    socket.emit('call_answer', { callSessionId, sdp });
  }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
}

export async function emitCallIceCandidate(callSessionId, candidate) {
  const payload = { callSessionId, candidate };

  if (!socket) {
    pendingIceCandidateEmits.push(payload);
    return;
  }

  if (!socket.connected) {
    pendingIceCandidateEmits.push(payload);
    return;
  }

  try {
    await emitWithRetry(() => {
      socket.emit('call_ice_candidate', payload);
    }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
    await flushPendingIceCandidateEmits();
  } catch {
    pendingIceCandidateEmits.push(payload);
  }
}

async function emitWithAck(event, payload, timeoutMs = CALL_SIGNAL_EMIT_TIMEOUT_MS) {
  if (!socket) {
    throw new Error('Call server unreachable');
  }

  if (!socket.connected) {
    await waitForSocketConnected(socket, timeoutMs);
  }

  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (err, response) => {
      if (err) {
        reject(new Error('Call server unreachable'));
        return;
      }
      if (response?.success === false) {
        reject(new Error(response.error || 'Call signal failed'));
        return;
      }
      resolve(response);
    });
  });
}

export async function emitCallDecline(callSessionId) {
  await emitWithRetry(() => {
    socket.emit('call_decline', { callSessionId });
  });
}

export async function emitCallCancel(callSessionId) {
  await emitWithRetry(() => {
    socket.emit('call_cancel', { callSessionId });
  });
}

export async function emitCallEnd(callSessionId) {
  await emitWithAck('call_end', { callSessionId });
}

export async function emitCallRetryRequest(callSessionId) {
  await emitWithRetry(() => {
    socket.emit('call_retry_request', { callSessionId });
  }, CALL_SIGNAL_EMIT_TIMEOUT_MS);
}

export function disconnectSocket() {
  if (socket) {
    socket.io.off('reconnect_attempt', handleReconnectAttempt);
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    listenersBound = false;
    callListenersBound = false;
    presenceListenersBound = false;
    pendingChannelJoinId = null;
    connectPromise = null;
    pendingCallHandlers = null;
    pendingIceCandidateEmits.length = 0;
    useSocketStore.getState().reset();
  }
}

export function getSocket() {
  return socket;
}

export function emitChannelJoin(channelId) {
  const id = Number(channelId);
  if (Number.isNaN(id)) return;

  if (socket?.connected) {
    socket.emit('channel_join', { channelId: id });
    pendingChannelJoinId = null;
  } else {
    pendingChannelJoinId = id;
  }
}

export function emitChannelLeave(channelId) {
  const id = Number(channelId);
  if (Number.isNaN(id)) return;

  if (pendingChannelJoinId === id) {
    pendingChannelJoinId = null;
  }

  if (socket?.connected) {
    socket.emit('channel_leave', { channelId: id });
  }
}

export function rejoinActiveChannel(activeChannelId) {
  if (activeChannelId != null) {
    emitChannelJoin(activeChannelId);
  }
}

export function emitTypingStart(channelId) {
  const id = Number(channelId);
  if (Number.isNaN(id) || !socket?.connected) return;
  socket.emit('typing_start', { channelId: id });
}

export function emitTypingStop(channelId) {
  const id = Number(channelId);
  if (Number.isNaN(id) || !socket?.connected) return;
  socket.emit('typing_stop', { channelId: id });
}
