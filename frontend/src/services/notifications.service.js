import api from './api';

export async function fetchNotifications(limit = 50) {
  const { data } = await api.get('/api/notifications', { params: { limit } });
  return data.data;
}

export async function markNotificationRead(id) {
  const { data } = await api.patch(`/api/notifications/${id}/read`);
  return data.data;
}

export async function markAllNotificationsRead() {
  const { data } = await api.patch('/api/notifications/read-all');
  return data.data;
}
