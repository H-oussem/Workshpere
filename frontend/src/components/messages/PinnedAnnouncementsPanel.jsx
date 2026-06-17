import { useState } from 'react';
import MentionText from './MentionText';
import MessageAttachments from './MessageAttachments';
import { PINNED_THREAD_VISIBLE } from '../../utils/announcementDisplay';

function formatTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function PinButton({ isPinned, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={isPinned ? 'Unpin announcement' : 'Pin announcement'}
      aria-label={isPinned ? 'Unpin announcement' : 'Pin announcement'}
      className={`shrink-0 rounded-md p-1 transition-colors ${
        isPinned
          ? 'text-accent-warm hover:bg-accent-warm/10'
          : 'text-ink-muted hover:bg-warm-surface hover:text-accent-warm'
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M12 17v5" />
        <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v3.76" />
      </svg>
    </button>
  );
}

function PinnedCard({
  item,
  channelMembers,
  canModerate,
  onPinToggle,
  canDelete,
  onDelete,
}) {
  const user = item.user || item.sender;

  return (
    <div className="rounded-lg border border-accent-warm/20 bg-accent-warm/5 px-3 py-2">
      <div className="mb-1 flex items-center gap-2">
        <span className="truncate text-xs font-semibold text-ink-primary">
          {user?.name || 'Unknown'}
        </span>
        <span className="shrink-0 text-[10px] font-medium text-accent-warm">Pinned</span>
        <span className="shrink-0 text-[10px] text-ink-muted">{formatTime(item.createdAt)}</span>
        <div className="ml-auto flex items-center gap-1">
          {canModerate && (
            <PinButton
              isPinned
              onToggle={() => onPinToggle(item.id, true)}
            />
          )}
          {canDelete?.(item) && (
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              title="Delete message"
              aria-label="Delete message"
              className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-semantic-error/10 hover:text-semantic-error"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
            </button>
          )}
        </div>
      </div>
      {item.content ? (
        <MentionText
          content={item.content}
          members={channelMembers}
          className="line-clamp-2 whitespace-pre-wrap break-words text-sm text-ink-primary"
          mentionClassName="font-medium text-accent-warm"
        />
      ) : null}
      <MessageAttachments attachments={item.attachments} />
    </div>
  );
}

function PinnedAnnouncementsPanel({
  pinnedItems,
  channelMembers = [],
  canModerate = false,
  onPinToggle,
  canDelete,
  onDelete,
  defaultExpanded = false,
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  if (!pinnedItems.length) return null;

  const hasOverflow = pinnedItems.length > PINNED_THREAD_VISIBLE;
  const visibleItems = isExpanded
    ? pinnedItems
    : pinnedItems.slice(0, PINNED_THREAD_VISIBLE);
  const hiddenCount = pinnedItems.length - PINNED_THREAD_VISIBLE;

  return (
    <section
      className="mb-3 shrink-0 rounded-xl border border-stone-200/60 bg-card-base shadow-premium-sm"
      aria-label="Pinned announcements"
    >
      <button
        type="button"
        onClick={() => hasOverflow && setIsExpanded((prev) => !prev)}
        aria-expanded={hasOverflow ? isExpanded : undefined}
        disabled={!hasOverflow}
        className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left focus:outline-none focus:ring-2 focus:ring-accent-warm/20 ${
          hasOverflow
            ? 'cursor-pointer transition-colors hover:bg-warm-surface'
            : 'cursor-default'
        }`}
      >
        <span className="text-xs font-semibold text-accent-warm">
          {pinnedItems.length} pinned announcement{pinnedItems.length === 1 ? '' : 's'}
        </span>
        {hasOverflow && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${
              isExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        )}
      </button>

      <div className="flex flex-col gap-2 border-t border-stone-200/60 px-3 py-2">
        {visibleItems.map((item) => (
          <PinnedCard
            key={item.id}
            item={item}
            channelMembers={channelMembers}
            canModerate={canModerate}
            onPinToggle={onPinToggle}
            canDelete={canDelete}
            onDelete={onDelete}
          />
        ))}

        {hasOverflow && !isExpanded && (
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="rounded-lg py-1.5 text-xs font-medium text-accent-warm transition-colors hover:bg-accent-warm/10 focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
          >
            Show {hiddenCount} more
          </button>
        )}

        {hasOverflow && isExpanded && (
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            className="rounded-lg py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
          >
            Show less
          </button>
        )}
      </div>
    </section>
  );
}

export default PinnedAnnouncementsPanel;
