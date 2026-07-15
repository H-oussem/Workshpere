import { formatPresenceLabel } from './presenceDisplay';
import { getCallEventPreview } from '../components/messages/CallSystemMessage';
import { isAudioAttachment } from './fileDisplay';

export function getDmPeer(channel, currentUserId) {
  if (!channel || channel.type !== 'DM' || !channel.members) return null;
  const peerMember = channel.members.find(
    (member) => Number(member.userId) !== Number(currentUserId)
  );
  return peerMember ? peerMember.user : null;
}

export function getDmPeerLastReadAt(channel, currentUserId) {
  if (!channel || channel.type !== 'DM' || !channel.members) return null;
  const peerMember = channel.members.find(
    (member) => Number(member.userId) !== Number(currentUserId)
  );
  return peerMember?.lastReadAt ?? null;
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
  const lastMessage = channel?.lastMessage;
  if (!lastMessage) return 'No messages yet';

  if (lastMessage.type === 'CALL_EVENT' || lastMessage.callLogId != null) {
    return getCallEventPreview(lastMessage);
  }

  if (!lastMessage.content) {
    if (lastMessage.attachments?.some((a) => isAudioAttachment(a.fileType))) {
      const prefix =
        currentUserId != null && Number(lastMessage.senderId) === Number(currentUserId)
          ? 'You: '
          : '';
      return `${prefix}🎤 Voice message`;
    }
    if (lastMessage.attachments?.length) {
      const prefix =
        currentUserId != null && Number(lastMessage.senderId) === Number(currentUserId)
          ? 'You: '
          : '';
      return `${prefix}📎 Attachment`;
    }
    return 'No messages yet';
  }

  const prefix =
    currentUserId != null && Number(lastMessage.senderId) === Number(currentUserId)
      ? 'You: '
      : '';

  return `${prefix}${lastMessage.content}`;
}

export function formatStatusLabel(status) {
  return formatPresenceLabel(status);
}

export function partitionChannelsByType(channels = []) {
  return {
    announcements: channels.filter((c) => c.type === 'ANNOUNCEMENT'),
    groups: channels.filter((c) => c.type === 'GROUP'),
    dms: channels.filter((c) => c.type === 'DM'),
  };
}

export function getUnreadChannels(channels = [], { limit = 5 } = {}) {
  return [...channels]
    .filter((c) => (c.unreadCount || 0) > 0)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, limit);
}

export function canManageGroupMembers(channel, user) {
  if (!channel || channel.type !== 'GROUP' || !user) return false;
  return Number(channel.createdBy) === Number(user.id) || user.role === 'ADMIN';
}

export function canLeaveGroup(channel) {
  if (!channel || channel.type !== 'GROUP') return false;
  return (channel.members?.length ?? 0) >= 2;
}

export function dedupeDmChannels(channels = [], currentUserId) {
  const seenPeerIds = new Set();

  return channels.filter((channel) => {
    if (channel.type !== 'DM') return true;

    const peerId = getDmPeer(channel, currentUserId)?.id;
    if (peerId == null) return true;

    const numericPeerId = Number(peerId);
    if (seenPeerIds.has(numericPeerId)) return false;

    seenPeerIds.add(numericPeerId);
    return true;
  });
}
