import api from './api';

export async function login(email, password) {
  const { data } = await api.post('/api/auth/login', { email, password });
  return data;
}

export async function logout() {
  const { data } = await api.post('/api/auth/logout');
  return data;
}

export async function getSocketToken() {
  const { data } = await api.get('/api/auth/socket-token');
  if (!data.success || !data.data?.token) {
    throw new Error(data.error || 'Failed to get socket token');
  }
  return data.data.token;
}

export async function getMe() {
  const { data } = await api.get('/api/auth/me');
  return data;
}

export async function forgotPassword(email) {
  const { data } = await api.post('/api/auth/forgot-password', { email });
  return data;
}

export async function validateResetToken(token) {
  const { data } = await api.get('/api/auth/reset-password/validate', {
    params: { token },
  });
  return data;
}

export async function resetPassword(token, newPassword) {
  const { data } = await api.post('/api/auth/reset-password', { token, newPassword });
  return data;
}
