import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import MessageComposer from '../messages/MessageComposer';
import PinnedAnnouncementsPanel from '../messages/PinnedAnnouncementsPanel';
import MessageStreamItems from './MessageStreamItems';
import EmptyState from './EmptyState';
import TypingIndicator from './TypingIndicator';

const SKELETON_COUNT = 8;

function isNearBottom(el, threshold = 100) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

function MessageStream({
  items = [],
  currentUserId,
  onSend,
  isLoading = false,
  isSending = false,
  emptyMessage = 'No messages yet.',
  emptyIcon = 'messages',
  layoutVariant,
  channelType,
  showAttachments = false,
  isReadOnly = false,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false,
  channelMembers = [],
  canPin = false,
  onPinToggle,
  canDeleteMessage,
  onDelete,
  peerLastReadAt = null,
  onReactionToggle,
  onReply,
  canEditMessage,
  onEditMessage,
  canExtractTask,
  onExtractTask,
}) {
  const scrollContainerRef = useRef(null);
  const isFirstLoadRef = useRef(true);
  const prevLengthRef = useRef(0);
  const wasNearBottomRef = useRef(true);

  useLayoutEffect(() => {
    isFirstLoadRef.current = true;
    prevLengthRef.current = 0;
    wasNearBottomRef.current = true;
  }, [items.length === 0 ? 'empty' : items[0]?.id]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return undefined;

    const onScroll = () => {
      wasNearBottomRef.current = isNearBottom(el);
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [items.length, isLoading]);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || items.length === 0) return;

    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      el.scrollTop = el.scrollHeight;
      prevLengthRef.current = items.length;
      wasNearBottomRef.current = true;
      return;
    }

    if (items.length > prevLengthRef.current) {
      const lastItem = items[items.length - 1];
      const lastIsOwn = Number(lastItem?.userId ?? lastItem?.user?.id ?? lastItem?.senderId) === Number(currentUserId);

      if (wasNearBottomRef.current || lastIsOwn) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        wasNearBottomRef.current = true;
      }
    }

    prevLengthRef.current = items.length;
  }, [items, items.length, currentUserId]);

  const gapClass = layoutVariant === 'standard' ? 'gap-0' : 'gap-3';

  const { pinnedItems, streamItems } = useMemo(() => {
    if (channelType !== 'ANNOUNCEMENT') {
      return { pinnedItems: [], streamItems: items };
    }
    return {
      pinnedItems: items.filter((m) => m.isPinned),
      streamItems: items.filter((m) => !m.isPinned),
    };
  }, [items, channelType]);

  const displayItems = channelType === 'ANNOUNCEMENT' ? streamItems : items;
  const showEmpty = displayItems.length === 0 && pinnedItems.length === 0;

  if (isLoading && items.length === 0) {
    return (
      <div className={`flex flex-1 flex-col ${gapClass} overflow-y-auto p-4`}>
        {Array.from({ length: SKELETON_COUNT }, (_, i) => (
          <div
            key={i}
            className={`animate-pulse rounded-2xl bg-stone-100 ${
              layoutVariant === 'dm'
                ? i % 2 === 0
                  ? 'ml-auto h-12 w-2/5'
                  : 'mr-auto h-12 w-1/2'
                : 'h-16 w-full'
            }`}
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <div
        ref={scrollContainerRef}
        className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden p-4"
      >
        {/* mt-auto bottom-anchors the conversation (WhatsApp-style) when it's
            shorter than the viewport, and collapses to 0 once it overflows so
            normal top-to-bottom scrolling is unaffected. */}
        <div className={`mt-auto flex flex-col ${gapClass}`}>
          {hasMore && onLoadMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="rounded-full border border-stone-200/60 bg-card-base px-4 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:opacity-60"
              >
                {isLoadingMore ? 'Loading...' : 'Load older messages'}
              </button>
            </div>
          )}

          {showEmpty && !isLoading && (
            <EmptyState icon={emptyIcon} title={emptyMessage} />
          )}

          {channelType === 'ANNOUNCEMENT' && pinnedItems.length > 0 && (
            <PinnedAnnouncementsPanel
              pinnedItems={pinnedItems}
              channelMembers={channelMembers}
              canModerate={canPin}
              onPinToggle={onPinToggle}
              canDelete={canDeleteMessage}
              onDelete={onDelete}
            />
          )}

          <MessageStreamItems
            items={displayItems}
            currentUserId={currentUserId}
            layoutVariant={layoutVariant}
            channelMembers={channelMembers}
            canPin={canPin}
            onPinToggle={onPinToggle}
            canDeleteMessage={canDeleteMessage}
            onDelete={onDelete}
            peerLastReadAt={peerLastReadAt}
            onReactionToggle={onReactionToggle}
            onReply={onReply}
            canEditMessage={canEditMessage}
            onEditMessage={onEditMessage}
            canExtractTask={canExtractTask}
            onExtractTask={onExtractTask}
          />

          {showAttachments && (
            <p className="sr-only">Attachments supported</p>
          )}
        </div>
      </div>

      <TypingIndicator channelMembers={channelMembers} />

      <MessageComposer
        onSend={onSend}
        isSending={isSending}
        isReadOnly={isReadOnly}
        channelMembers={channelMembers}
        currentUserId={currentUserId}
        channelType={channelType}
      />
    </>
  );
}

export default MessageStream;
