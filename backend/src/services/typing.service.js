// In-memory only — fine for the current single-process deployment. If this
// backend ever runs multi-instance (PM2 cluster, multiple containers), typing
// state would need to move to Redis pub/sub to stay consistent across processes.
const TYPING_TIMEOUT_MS = 6000;

/** @type {Map<number, Map<number, NodeJS.Timeout>>} */
const typingByChannel = new Map();

function getChannelMap(channelId) {
  const cId = Number(channelId);
  if (!typingByChannel.has(cId)) typingByChannel.set(cId, new Map());
  return typingByChannel.get(cId);
}

function startTyping(channelId, userId, onExpire) {
  const cId = Number(channelId);
  const uid = Number(userId);
  const channelMap = getChannelMap(cId);

  const existingTimer = channelMap.get(uid);
  if (existingTimer) clearTimeout(existingTimer);

  const timer = setTimeout(() => {
    channelMap.delete(uid);
    if (channelMap.size === 0) typingByChannel.delete(cId);
    onExpire?.(cId, uid);
  }, TYPING_TIMEOUT_MS);

  channelMap.set(uid, timer);
}

function stopTyping(channelId, userId) {
  const cId = Number(channelId);
  const uid = Number(userId);
  const channelMap = typingByChannel.get(cId);
  if (!channelMap?.has(uid)) return false;

  clearTimeout(channelMap.get(uid));
  channelMap.delete(uid);
  if (channelMap.size === 0) typingByChannel.delete(cId);
  return true;
}

function stopAllTypingForUser(userId, onExpire) {
  const uid = Number(userId);
  for (const [channelId, channelMap] of typingByChannel.entries()) {
    if (channelMap.has(uid)) {
      clearTimeout(channelMap.get(uid));
      channelMap.delete(uid);
      if (channelMap.size === 0) typingByChannel.delete(channelId);
      onExpire?.(channelId, uid);
    }
  }
}

module.exports = {
  TYPING_TIMEOUT_MS,
  startTyping,
  stopTyping,
  stopAllTypingForUser,
};
