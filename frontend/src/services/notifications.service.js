import api from './api';

const NOTIFICATION_LIMIT = 50;

export async function fetchNotifications({ limit = NOTIFICATION_LIMIT, beforeId } = {}) {
  const params = { limit };
  if (beforeId != null) params.beforeId = beforeId;
  const { data } = await api.get('/api/notifications', { params });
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
