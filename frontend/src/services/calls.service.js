import api from './api';

const ICE_CONFIG_REQUEST_TIMEOUT_MS = 5_000;

export async function getIceConfig() {
  const { data } = await api.get('/api/calls/ice-config', {
    timeout: ICE_CONFIG_REQUEST_TIMEOUT_MS,
  });
  return data.data;
}

export async function getRecentCalls(limit = 10) {
  const { data } = await api.get('/api/calls/recent', { params: { limit } });
  return data.data.calls;
}
