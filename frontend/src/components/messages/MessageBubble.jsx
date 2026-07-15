import { useEffect, useRef, useState } from 'react';
import MessageAttachments from './MessageAttachments';
import MentionText from './MentionText';
import MessageActionsMenu from './MessageActionsMenu';
import { QUICK_REACTIONS } from '../../utils/reactions';

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

function getReplyPreviewText(replyTo) {
  if (!replyTo) return '';
  if (replyTo.deletedAt) return 'Original message was deleted';
  if (replyTo.type === 'CALL_EVENT') return 'Call';
  if (replyTo.content?.trim()) return replyTo.content;
  if (replyTo.attachments?.length > 0) return '📎 Attachment';
  return '';
}

function groupReactions(reactions) {
  const byEmoji = new Map();
  for (const r of reactions) {
    if (!byEmoji.has(r.emoji)) byEmoji.set(r.emoji, []);
    byEmoji.get(r.emoji).push(r.userId);
  }
  return [...byEmoji.entries()].map(([emoji, userIds]) => ({ emoji, userIds, count: userIds.length }));
}

function formatMessageTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ReadReceiptTicks({ isRead }) {
  return (
    <span
      className="inline-flex shrink-0 items-center text-ink-muted"
      aria-label={isRead ? 'Read' : 'Sent'}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
        aria-hidden="true"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
      {isRead && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="-ml-1.5 h-3 w-3"
          aria-hidden="true"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      )}
    </span>
  );
}

const PICKER_CLEARANCE_PX = 72; // picker (~62px) + margin; room needed to open upward
const PICKER_WIDTH_PX = 340; // picker (~320px) + margin; room needed to the right of the trigger before flipping horizontally

function getScrollParent(el) {
  let node = el?.parentElement;
  while (node) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
    node = node.parentElement;
  }
  return null;
}

function ReactionTriggerButton({ myEmoji, onSelect }) {
  const [isOpen, setIsOpen] = useState(false);
  // Open upward by default, but flip down if the trigger is too close to the
  // top of its scroll container (e.g. the topmost message in a scrolled-up
  // thread) so the picker is never clipped by the container's overflow.
  const [dropUp, setDropUp] = useState(true);
  // Extend rightward by default, but anchor to the right (extend leftward)
  // when there isn't room to the right of the trigger — otherwise the picker
  // clips off-screen on own-message bubbles, whose trigger sits close to the
  // right edge of the message area.
  const [alignRight, setAlignRight] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  function handleToggle() {
    if (!isOpen && triggerRef.current) {
      const tRect = triggerRef.current.getBoundingClientRect();
      // The picker is clipped by the scrollable message container, not the
      // viewport — so measure headroom against that container's bounds.
      const scrollParent = getScrollParent(triggerRef.current);
      const bRect = scrollParent
        ? scrollParent.getBoundingClientRect()
        : { top: 0, right: window.innerWidth };
      setDropUp(tRect.top - bRect.top > PICKER_CLEARANCE_PX);
      setAlignRight(bRect.right - tRect.left < PICKER_WIDTH_PX);
    }
    setIsOpen((v) => !v);
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        title="React"
        aria-label="Add reaction"
        className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-200/60 bg-card-base text-ink-muted shadow-dropdown transition-colors hover:bg-warm-surface hover:text-accent-warm"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <path d="M9 9h.01M15 9h.01" />
        </svg>
      </button>
      {isOpen && (
        <div
          className={`absolute z-50 flex items-center gap-1.5 rounded-full border border-stone-200/60 bg-card-base px-3 py-2 shadow-premium-lg ${
            dropUp ? 'bottom-full mb-1' : 'top-full mt-1'
          } ${alignRight ? 'right-0' : 'left-0'}`}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect(emoji);
                setIsOpen(false);
              }}
              aria-label={`React with ${emoji}`}
              className={`flex h-11 w-11 items-center justify-center rounded-full text-2xl transition-transform hover:scale-125 ${
                myEmoji === emoji ? 'bg-accent-warm/10' : ''
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MessageBubble({
  message,
  isOwn,
  currentUserId,
  channelMembers = [],
  canDelete = false,
  onDelete,
  canPin = false,
  isPinned = false,
  onPinToggle,
  peerLastReadAt = null,
  showReadReceipt = false,
  onReactionToggle,
  onReply,
}) {
  const hasText = Boolean(message.content?.trim());
  const hasAttachments = message.attachments?.length > 0;
  const isRead =
    showReadReceipt &&
    isOwn &&
    peerLastReadAt &&
    new Date(peerLastReadAt) >= new Date(message.createdAt);
  const myReaction = message.reactions?.find((r) => Number(r.userId) === Number(currentUserId));
  const replyPreview = getReplyPreviewText(message.replyTo);

  const [menu, setMenu] = useState({ open: false, x: 0, y: 0 });
  const longPressTimerRef = useRef(null);
  const longPressStartRef = useRef(null);

  function openMenuAt(x, y) {
    setMenu({ open: true, x, y });
  }

  function closeMenu() {
    setMenu((m) => (m.open ? { ...m, open: false } : m));
  }

  function handleContextMenu(e) {
    e.preventDefault();
    openMenuAt(e.clientX, e.clientY);
  }

  function handleTouchStart(e) {
    const touch = e.touches[0];
    longPressStartRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = setTimeout(() => {
      openMenuAt(touch.clientX, touch.clientY);
    }, LONG_PRESS_MS);
  }

  function clearLongPress() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function handleTouchMove(e) {
    const start = longPressStartRef.current;
    if (!start) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - start.x);
    const dy = Math.abs(touch.clientY - start.y);
    if (dx > LONG_PRESS_MOVE_TOLERANCE_PX || dy > LONG_PRESS_MOVE_TOLERANCE_PX) {
      clearLongPress();
    }
  }

  function handleReplyClick() {
    const original = document.querySelector(`[data-message-id="${message.replyTo.id}"]`);
    if (!original) return;
    original.scrollIntoView({ block: 'center', behavior: 'smooth' });
    original.classList.add('ring-2', 'ring-accent-warm', 'ring-offset-2');
    setTimeout(() => {
      original.classList.remove('ring-2', 'ring-accent-warm', 'ring-offset-2');
    }, 1200);
  }

  return (
    <div className={`group flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        data-message-id={message.id}
        onContextMenu={handleContextMenu}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={clearLongPress}
        onTouchCancel={clearLongPress}
        className={`relative flex max-w-[75%] flex-col rounded-2xl transition-shadow ${isOwn ? 'items-end' : 'items-start'}`}
      >
        {!isOwn && message.sender?.name && (
          <p className="mb-1 px-0.5 text-xs font-medium text-ink-muted">{message.sender.name}</p>
        )}

        {onReactionToggle && (
          <div
            className={`absolute -top-2 opacity-0 transition-opacity [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${
              isOwn ? '-left-14' : '-right-14'
            }`}
          >
            <ReactionTriggerButton
              myEmoji={myReaction?.emoji}
              onSelect={(emoji) => onReactionToggle(message.id, emoji)}
            />
          </div>
        )}

        {isPinned && (
          <p className="mb-1 px-0.5 text-[10px] font-medium text-accent-warm">Pinned</p>
        )}

        {message.replyTo && (
          <button
            type="button"
            onClick={handleReplyClick}
            className={`mb-1 flex max-w-full flex-col items-start rounded-lg border-l-2 border-accent-warm/50 bg-warm-surface/60 px-2 py-1 text-left transition-colors hover:bg-warm-surface ${
              isOwn ? 'self-end' : 'self-start'
            }`}
          >
            <span className="text-xs font-semibold text-accent-warm">
              {message.replyTo.sender?.name || 'Unknown'}
            </span>
            <span
              className={`max-w-[220px] truncate text-xs ${
                message.replyTo.deletedAt ? 'italic text-ink-muted' : 'text-ink-muted'
              }`}
            >
              {replyPreview}
            </span>
          </button>
        )}

        {hasText && (
          <div
            className={`rounded-2xl px-4 py-2.5 ${
              isOwn
                ? 'rounded-br-md bg-accent-warm text-white'
                : 'rounded-bl-md bg-warm-surface text-ink-primary'
            }`}
          >
            <MentionText
              content={message.content}
              members={channelMembers}
              className="whitespace-pre-wrap break-words text-sm"
              mentionClassName={isOwn ? 'font-semibold underline decoration-white/40' : 'font-medium text-accent-warm'}
            />
          </div>
        )}

        {hasAttachments && (
          <div className={hasText ? 'mt-1.5' : ''}>
            <MessageAttachments
              attachments={message.attachments}
              variant="natural"
            />
          </div>
        )}

        {message.reactions?.length > 0 && (
          <div className={`mt-1 flex flex-wrap gap-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
            {groupReactions(message.reactions).map(({ emoji, userIds, count }) => {
              const isMine = userIds.some((uid) => Number(uid) === Number(currentUserId));
              const names = userIds
                .map((uid) => channelMembers.find((m) => Number(m.id) === Number(uid))?.name)
                .filter(Boolean);
              const tooltip =
                names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} others` : names.join(', ');
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReactionToggle?.(message.id, emoji)}
                  title={tooltip}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-base transition-colors ${
                    isMine
                      ? 'border-accent-warm/40 bg-accent-warm/10 text-accent-warm'
                      : 'border-stone-200/60 bg-warm-surface text-ink-muted hover:bg-stone-100'
                  }`}
                >
                  <span className="text-lg leading-none">{emoji}</span>
                  <span className="font-medium">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-1 flex items-center gap-1 px-0.5">
          {showReadReceipt && isOwn && (
            <ReadReceiptTicks isRead={Boolean(isRead)} />
          )}
          <p className="text-[10px] text-ink-muted">
            {formatMessageTime(message.createdAt)}
          </p>
        </div>
      </div>

      <MessageActionsMenu
        open={menu.open}
        x={menu.x}
        y={menu.y}
        message={message}
        currentUserId={currentUserId}
        canPin={canPin}
        isPinned={isPinned}
        canDelete={canDelete}
        onReactionToggle={onReactionToggle}
        onPinToggle={onPinToggle}
        onDelete={onDelete}
        onReply={onReply ? () => onReply(message) : undefined}
        onClose={closeMenu}
      />
    </div>
  );
}

export default MessageBubble;
