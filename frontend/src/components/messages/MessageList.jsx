import { useEffect, useLayoutEffect, useRef } from 'react';
import useMessagesStore from '../../store/messagesStore';
import { isOwnMessage } from '../../utils/messageUtils';
import MessageBubble from './MessageBubble';

const SKELETON_COUNT = 8;

function isNearBottom(el, threshold = 100) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

function MessageList({ channelId, messages, currentUserId }) {
  const scrollContainerRef = useRef(null);
  const pendingScrollAdjust = useRef(null);
  const isFirstLoadRef = useRef(true);
  const prevLengthRef = useRef(0);
  const wasNearBottomRef = useRef(true);

  const hasMore = useMessagesStore(
    (state) => state.hasMoreByChannelId[channelId] ?? false
  );
  const isLoadingMessages = useMessagesStore((state) => state.isLoadingMessages);
  const fetchMessages = useMessagesStore((state) => state.fetchMessages);

  const handleLoadMore = async () => {
    const el = scrollContainerRef.current;
    if (!el || isLoadingMessages) return;
    pendingScrollAdjust.current = el.scrollHeight;
    await fetchMessages(channelId, { loadMore: true });
  };

  useLayoutEffect(() => {
    isFirstLoadRef.current = true;
    prevLengthRef.current = 0;
    pendingScrollAdjust.current = null;
    wasNearBottomRef.current = true;
  }, [channelId]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return undefined;

    const onScroll = () => {
      wasNearBottomRef.current = isNearBottom(el);
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [channelId, messages.length, isLoadingMessages]);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messages.length === 0) return;

    if (pendingScrollAdjust.current !== null) {
      const previousHeight = pendingScrollAdjust.current;
      pendingScrollAdjust.current = null;
      el.scrollTop = el.scrollHeight - previousHeight;
      prevLengthRef.current = messages.length;
      wasNearBottomRef.current = isNearBottom(el);
      return;
    }

    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      el.scrollTop = el.scrollHeight;
      prevLengthRef.current = messages.length;
      wasNearBottomRef.current = true;
      return;
    }

    if (messages.length > prevLengthRef.current) {
      const lastMessage = messages[messages.length - 1];
      const lastIsOwn = isOwnMessage(lastMessage, currentUserId);

      if (wasNearBottomRef.current || lastIsOwn) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        wasNearBottomRef.current = true;
      }
    }

    prevLengthRef.current = messages.length;
  }, [messages, messages.length, currentUserId]);

  if (isLoadingMessages && messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {Array.from({ length: SKELETON_COUNT }, (_, i) => (
          <div
            key={i}
            className={`animate-pulse rounded-2xl bg-stone-100 ${
              i % 2 === 0 ? 'ml-auto h-12 w-2/5' : 'mr-auto h-12 w-1/2'
            }`}
          />
        ))}
      </div>
    );
  }

  return (
    <div ref={scrollContainerRef} className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMessages}
            className="rounded-full border border-stone-200/60 bg-card-base px-4 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:opacity-60"
          >
            {isLoadingMessages ? 'Loading...' : 'Load older messages'}
          </button>
        </div>
      )}

      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
          isOwn={isOwnMessage(message, currentUserId)}
        />
      ))}
    </div>
  );
}

export default MessageList;
