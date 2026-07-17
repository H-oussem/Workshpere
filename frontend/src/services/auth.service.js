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

export async function signup({ name, email, password, workspaceName, template }) {
  const { data } = await api.post('/api/auth/signup', { name, email, password, workspaceName, template });
  return data;
}

export async function getMyWorkspaces() {
  const { data } = await api.get('/api/auth/my-workspaces');
  return data;
}

export async function switchWorkspace(workspaceId) {
  const { data } = await api.post('/api/auth/switch-workspace', { workspaceId });
  return data;
}

export async function createWorkspace(name) {
  const { data } = await api.post('/api/workspaces', { name });
  return data;
}

// Normalizes the 401 {requiresLogin, email} and 400 {needsAccount} responses
// into regular return values (rather than thrown errors) so callers can
// branch on them directly — genuine failures (403/expired/500) still throw.
export async function acceptInvite({ token, name, password }) {
  try {
    const { data } = await api.post('/api/invites/accept', { token, name, password });
    return data;
  } catch (err) {
    const body = err.response?.data;
    if (err.response?.status === 401 && body?.requiresLogin) return body;
    if (err.response?.status === 400 && body?.needsAccount) return body;
    throw err;
  }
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
