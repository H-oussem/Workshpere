import api from './api';

export async function getUsers(params = {}) {
  const { data } = await api.get('/api/users', { params });
  return data.data.users;
}

export async function getUser(id) {
  const { data } = await api.get(`/api/users/${id}`);
  return data.data.user;
}

export async function updateProfile(profileData) {
  const { data } = await api.patch('/api/users/me', profileData);
  return data.data.user;
}

export async function updateStatus(status) {
  const { data } = await api.patch('/api/users/me/status', { status });
  return data.data.user;
}

export async function updateNotificationPrefs(prefs) {
  const { data } = await api.patch('/api/users/me', prefs);
  return data.data.user;
}

export async function uploadAvatar(file) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await api.post('/api/users/me/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

  return data.data.user;
}

export async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  const { data } = await api.patch('/api/users/me/password', {
    currentPassword,
    newPassword,
    confirmPassword,
  });
  return data.data;
}
