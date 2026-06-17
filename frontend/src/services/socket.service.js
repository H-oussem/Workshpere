import { io } from 'socket.io-client';
import useAuthStore from '../store/authStore';
import useDirectoryStore from '../store/directoryStore';
import useMessagesStore from '../store/messagesStore';
import useProjectsStore from '../store/projectsStore';

let socket = null;
let listenersBound = false;
let callListenersBound = false;
let presenceListenersBound = false;
let pendingChannelJoinId = null;

function getSocketUrl() {
  if (import.meta.env.DEV) {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
    return apiUrl.replace(/\/api\/?$/, '');
  }
  return window.location.origin;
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

export function connectSocket(storeHandlers) {
  if (socket) return socket;

  socket = io(getSocketUrl(), {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: true,
  });

  bindPresenceListeners(socket);

  if (!listenersBound && storeHandlers) {
    socket.on('channel_new', (channel) => {
      storeHandlers.onChannelNew(channel);
    });

    socket.on('message_new', (message) => {
      storeHandlers.onMessageNew(message);
    });

    socket.on('channel_read_update', (payload) => {
      storeHandlers.onChannelReadUpdate(payload);
    });

    socket.on('session_error', (err) => {
      storeHandlers.onSessionError(err);
    });

    socket.on('notification_receive', (notification) => {
      storeHandlers.onNotificationReceive?.(notification);
    });

    socket.on('message_pinned', (payload) => {
      storeHandlers.onMessagePinned?.(payload);
    });

    socket.on('message_deleted', (payload) => {
      storeHandlers.onMessageDeleted?.(payload);
    });

    socket.on('channel_member_added', (payload) => {
      storeHandlers.onChannelMemberAdded?.(payload);
    });

    socket.on('channel_member_removed', (payload) => {
      storeHandlers.onChannelMemberRemoved?.(payload);
    });

    socket.on('connect_error', (err) => {
      if (err.message?.includes('Authentication')) {
        useAuthStore.getState().checkAuth();
      }
    });

    socket.on('connect', () => {
      flushChannelJoin(storeHandlers.getActiveChannelId);
    });

    socket.on('reconnect', () => {
      flushChannelJoin(storeHandlers.getActiveChannelId);
    });

    listenersBound = true;
  }

  return socket;
}

export function bindCallHandlers(handlers) {
  if (!socket || callListenersBound || !handlers) return;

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

export function emitCallInitiate(receiverId) {
  socket?.emit('call_initiate', { receiverId: Number(receiverId) });
}

export function emitCallAccept(callSessionId) {
  socket?.emit('call_accept', { callSessionId });
}

export function emitCallOffer(callSessionId, sdp) {
  socket?.emit('call_offer', { callSessionId, sdp });
}

export function emitCallAnswer(callSessionId, sdp) {
  socket?.emit('call_answer', { callSessionId, sdp });
}

export function emitCallIceCandidate(callSessionId, candidate) {
  socket?.emit('call_ice_candidate', { callSessionId, candidate });
}

export function emitCallDecline(callSessionId) {
  socket?.emit('call_decline', { callSessionId });
}

export function emitCallCancel(callSessionId) {
  socket?.emit('call_cancel', { callSessionId });
}

export function emitCallEnd(callSessionId) {
  socket?.emit('call_end', { callSessionId });
}

export function emitCallRetryRequest(callSessionId) {
  socket?.emit('call_retry_request', { callSessionId });
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    listenersBound = false;
    callListenersBound = false;
    presenceListenersBound = false;
    pendingChannelJoinId = null;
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
