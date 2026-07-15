import api from './api';

export async function getChannels() {
  const { data } = await api.get('/api/channels');
  return data.data.channels;
}

export async function getChannelById(channelId) {
  const { data } = await api.get(`/api/channels/${channelId}`);
  return data.data;
}

export async function openDm(userId) {
  const { data } = await api.post('/api/channels/dm', { userId: Number(userId) });
  return data.data;
}

export async function createGroupChannel(name, memberIds) {
  const { data } = await api.post('/api/channels', { name, memberIds });
  return data.data;
}

export async function getMessages(channelId, params = {}) {
  const { data } = await api.get(`/api/channels/${channelId}/messages`, { params });
  return data.data.messages;
}

export async function sendMessage(channelId, { content = '', attachments = [], replyToId } = {}) {
  const payload = {};
  const trimmed = content?.trim();
  if (trimmed) payload.content = trimmed;
  if (attachments?.length > 0) payload.attachments = attachments;
  if (replyToId) payload.replyToId = replyToId;

  const { data } = await api.post(`/api/channels/${channelId}/messages`, payload);
  return data.data;
}

export async function markChannelRead(channelId) {
  const { data } = await api.patch(`/api/channels/${channelId}/read`);
  return data.data;
}

export async function addChannelMember(channelId, userId) {
  const { data } = await api.post(`/api/channels/${channelId}/members`, {
    userId: Number(userId),
  });
  return data.data.member;
}

export async function removeChannelMember(channelId, userId) {
  const { data } = await api.delete(`/api/channels/${channelId}/members/${userId}`);
  return data.data;
}

export async function setMessagePinned(messageId, pinned) {
  const { data } = await api.patch(`/api/messages/${messageId}/pin`, { pinned });
  return data.data.message;
}

export async function setMessageReaction(messageId, emoji) {
  const { data } = await api.post(`/api/messages/${messageId}/reactions`, { emoji });
  return data.data; // { messageId, channelId, reactions }
}

export async function deleteMessage(messageId) {
  const { data } = await api.delete(`/api/messages/${messageId}`);
  return data.data;
}

export async function editMessage(messageId, content) {
  const { data } = await api.patch(`/api/messages/${messageId}`, { content });
  return data.data.message;
}

export async function searchMessages(q, params = {}) {
  const { data } = await api.get('/api/messages/search', { params: { q, ...params } });
  return data.data;
}
