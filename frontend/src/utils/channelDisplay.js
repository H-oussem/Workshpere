export function getDmPeer(channel, currentUserId) {
  if (!channel || channel.type !== 'DM' || !channel.members) return null;
  const peerMember = channel.members.find(
    (member) => Number(member.userId) !== Number(currentUserId)
  );
  return peerMember ? peerMember.user : null;
}

export function getChannelTitle(channel, currentUserId) {
  if (!channel) return 'Conversation';
  if (channel.type === 'DM') {
    const peer = getDmPeer(channel, currentUserId);
    return peer?.name || 'Direct Message';
  }
  return channel.name || 'Group Channel';
}

export function getChannelSubtitle(channel, currentUserId) {
  if (!channel?.lastMessage?.content) {
    return 'No messages yet';
  }

  const { lastMessage } = channel;
  const prefix =
    currentUserId != null && Number(lastMessage.senderId) === Number(currentUserId)
      ? 'You: '
      : '';

  return `${prefix}${lastMessage.content}`;
}

export function formatStatusLabel(status) {
  if (!status) return 'Offline';
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function partitionChannelsByType(channels = []) {
  return {
    announcements: channels.filter((c) => c.type === 'ANNOUNCEMENT'),
    groups: channels.filter((c) => c.type === 'GROUP'),
    dms: channels.filter((c) => c.type === 'DM'),
  };
}
