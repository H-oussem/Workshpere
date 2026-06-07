import { io } from 'socket.io-client';

let socket = null;
let listenersBound = false;
let pendingChannelJoinId = null;

function getSocketUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  return apiUrl.replace(/\/api\/?$/, '');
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

    socket.on('connect_error', (err) => {
      if (err.message?.includes('Authentication')) {
        window.location.href = '/login';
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

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    listenersBound = false;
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
