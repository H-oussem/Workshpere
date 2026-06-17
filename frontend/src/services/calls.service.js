import api from './api';

export async function getIceConfig() {
  const { data } = await api.get('/api/calls/ice-config');
  return data.data;
}

export async function getRecentCalls(limit = 10) {
  const { data } = await api.get('/api/calls/recent', { params: { limit } });
  return data.data.calls;
}
