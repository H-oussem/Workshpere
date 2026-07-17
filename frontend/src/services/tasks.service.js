import api from './api';

export async function getTasks(projectId) {
  const { data } = await api.get(`/api/projects/${projectId}/tasks`);
  return data.data.tasks;
}

export async function getTask(projectId, taskId) {
  const { data } = await api.get(`/api/projects/${projectId}/tasks/${taskId}`);
  return data.data.task;
}

export async function createTask(projectId, payload) {
  const { data } = await api.post(`/api/projects/${projectId}/tasks`, payload);
  return data.data.task;
}

export async function updateTask(projectId, taskId, payload) {
  const { data } = await api.patch(`/api/projects/${projectId}/tasks/${taskId}`, payload);
  return data.data.task;
}

export async function deleteTask(projectId, taskId) {
  const { data } = await api.delete(`/api/projects/${projectId}/tasks/${taskId}`);
  return data.data;
}

export async function addTaskDependency(projectId, taskId, blockerId) {
  const { data } = await api.post(`/api/projects/${projectId}/tasks/${taskId}/dependencies`, {
    blockerId,
  });
  return data.data.task;
}

export async function removeTaskDependency(projectId, taskId, blockerId) {
  const { data } = await api.delete(
    `/api/projects/${projectId}/tasks/${taskId}/dependencies/${blockerId}`
  );
  return data.data.task;
}

export async function getTaskComments(projectId, taskId) {
  const { data } = await api.get(`/api/projects/${projectId}/tasks/${taskId}/comments`);
  return data.data.comments;
}

export async function addTaskComment(projectId, taskId, content) {
  const { data } = await api.post(`/api/projects/${projectId}/tasks/${taskId}/comments`, { content });
  return data.data.comment;
}
