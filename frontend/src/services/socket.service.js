import { io } from 'socket.io-client';

let socket = null;
let listenersBound = false;

function getSocketUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  return apiUrl.replace(/\/api\/?$/, '');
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

    socket.on('connect_error', (err) => {
      if (err.message?.includes('Authentication')) {
        window.location.href = '/login';
      }
    });

    socket.on('connect', () => {
      const activeChannelId = storeHandlers.getActiveChannelId();
      if (activeChannelId) {
        emitChannelJoin(activeChannelId);
      }
    });

    socket.on('reconnect', () => {
      const activeChannelId = storeHandlers.getActiveChannelId();
      if (activeChannelId) {
        emitChannelJoin(activeChannelId);
      }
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
  }
}

export function getSocket() {
  return socket;
}

export function emitChannelJoin(channelId) {
  if (socket?.connected) {
    socket.emit('channel_join', { channelId });
  }
}

export function emitChannelLeave(channelId) {
  if (socket?.connected) {
    socket.emit('channel_leave', { channelId });
  }
}
