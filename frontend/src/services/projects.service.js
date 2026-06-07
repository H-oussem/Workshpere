import api from './api';

export async function getProjects() {
  const { data } = await api.get('/api/projects');
  return data.data.projects;
}

export async function getProject(projectId) {
  const { data } = await api.get(`/api/projects/${projectId}`);
  return data.data.project;
}

export async function createProject(payload) {
  const { data } = await api.post('/api/projects', payload);
  return data.data.project;
}

export async function updateProject(projectId, payload) {
  const { data } = await api.patch(`/api/projects/${projectId}`, payload);
  return data.data.project;
}

export async function deleteProject(projectId) {
  const { data } = await api.delete(`/api/projects/${projectId}`);
  return data.data;
}

export async function addProjectMember(projectId, userId) {
  const { data } = await api.post(`/api/projects/${projectId}/members`, { userId: Number(userId) });
  return data.data.member;
}

export async function removeProjectMember(projectId, userId) {
  const { data } = await api.delete(`/api/projects/${projectId}/members/${userId}`);
  return data.data;
}
