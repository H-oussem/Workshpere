import api from './api';

export async function summarizeChannel(channelId) {
  const { data } = await api.post(`/api/ai/channels/${channelId}/summarize`);
  return data.data; // { summary }
}

export async function extractTaskFromMessage(messageId) {
  const { data } = await api.post(`/api/ai/messages/${messageId}/extract-task`);
  return data.data; // { title, description, assigneeName, dueDate }
}
