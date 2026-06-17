import api from './api';

export async function getAdminUsers({ search, includeInactive } = {}) {
  const { data } = await api.get('/api/admin/users', {
    params: {
      ...(search && { search }),
      ...(includeInactive && { includeInactive: 'true' }),
    },
  });
  return data.data.users;
}

export async function inviteUser(payload) {
  const { data } = await api.post('/api/admin/users', payload);
  return data.data.user;
}

export async function adminUpdateUser(userId, payload) {
  const { data } = await api.patch(`/api/admin/users/${userId}`, payload);
  return data.data.user;
}
