import api from './api';

export async function summarizeChannel(channelId) {
  const { data } = await api.post(`/api/ai/channels/${channelId}/summarize`);
  return data.data; // { summary }
}

export async function extractTaskFromMessage(messageId) {
  const { data } = await api.post(`/api/ai/messages/${messageId}/extract-task`);
  return data.data; // { title, description, assigneeName, dueDate, priority }
}

export async function suggestReplies(channelId) {
  const { data } = await api.post(`/api/ai/channels/${channelId}/suggest-replies`);
  return data.data; // { suggestions: string[] }
}

export async function parseSearchQuery(q) {
  const { data } = await api.post('/api/ai/search/parse-query', { q });
  return data.data; // { keywords, senderName, dateFrom, dateTo }
}
