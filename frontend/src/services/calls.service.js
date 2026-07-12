import api from './api';

// Dead-man's-switch only — webrtc.service.js's per-attempt AbortController is the real deadline owner.
const ICE_CONFIG_REQUEST_TIMEOUT_MS = 9_000;

export async function getIceConfig({ signal } = {}) {
  const { data } = await api.get('/api/calls/ice-config', {
    timeout: ICE_CONFIG_REQUEST_TIMEOUT_MS,
    signal,
  });
  return data.data;
}

export async function getRecentCalls(limit = 10) {
  const { data } = await api.get('/api/calls/recent', { params: { limit } });
  return data.data.calls;
}
