import api from './api';

export async function getWorkspace() {
  const { data } = await api.get('/api/workspace');
  return data.data.workspace;
}

export async function updateWorkspace(payload) {
  const { data } = await api.patch('/api/workspace', payload);
  return data.data.workspace;
}

export async function getDepartmentMemberCount(departmentName) {
  const encoded = encodeURIComponent(departmentName);
  const { data } = await api.get(`/api/workspace/departments/${encoded}/count`);
  return data.data.count;
}
