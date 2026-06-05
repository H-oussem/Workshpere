export function getMessageSenderId(message) {
  return message?.senderId ?? message?.sender?.id;
}

export function isOwnMessage(message, currentUserId) {
  const senderId = getMessageSenderId(message);
  if (senderId == null || currentUserId == null) return false;
  return Number(senderId) === Number(currentUserId);
}

export function normalizeMessage(message, fallbackSenderId) {
  const senderId = getMessageSenderId(message) ?? fallbackSenderId;
  return senderId != null ? { ...message, senderId } : message;
}
