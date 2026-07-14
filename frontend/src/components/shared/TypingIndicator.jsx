import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import useAuthStore from '../../store/authStore';
import useMessagesStore, { selectTypingUserIds } from '../../store/messagesStore';

function formatTypingLabel(names) {
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return `${names.length} people are typing…`;
}

function TypingIndicator({ channelMembers = [] }) {
  const [, forceTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const currentUserId = useAuthStore((state) => state.user?.id);
  const activeChannelId = useMessagesStore((state) => state.activeChannelId);
  const typingUserIds = useMessagesStore(
    useShallow((state) => selectTypingUserIds(state, activeChannelId, currentUserId))
  );

  if (typingUserIds.length === 0) return null;

  const names = typingUserIds
    .map((uid) => channelMembers.find((m) => Number(m.id) === uid)?.name)
    .filter(Boolean);

  if (names.length === 0) return null;

  return <div className="px-4 pb-1 text-xs italic text-ink-muted">{formatTypingLabel(names)}</div>;
}

export default TypingIndicator;
