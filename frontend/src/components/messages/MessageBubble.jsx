import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import MessageAttachments from './MessageAttachments';
import MentionText from './MentionText';
import MessageActionsMenu from './MessageActionsMenu';
import { QUICK_REACTIONS } from '../../utils/reactions';
import EmojiPickerPopover from './EmojiPickerPopover';
import { isAudioAttachment } from '../../utils/fileDisplay';

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

function getReplyPreviewText(replyTo) {
  if (!replyTo) return '';
  if (replyTo.deletedAt) return 'Original message was deleted';
  if (replyTo.type === 'CALL_EVENT') return 'Call';
  if (replyTo.content?.trim()) return replyTo.content;
  if (replyTo.attachments?.length > 0) {
    if (replyTo.attachments.every((a) => isAudioAttachment(a.fileType))) return '🎤 Voice message';
    return '📎 Attachment';
  }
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

const PICKER_PADDING_PX = 12;

function ReactionTriggerButton({ myEmoji, onSelect }) {
  const [isOpen, setIsOpen] = useState(false);
  const [showFullPicker, setShowFullPicker] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(e) {
      const inTrigger = containerRef.current?.contains(e.target);
      const inPopover = popoverRef.current?.contains(e.target);
      if (!inTrigger && !inPopover) setIsOpen(false);
    }
    function handleDismiss() {
      setIsOpen(false);
    }
    function handleScroll(e) {
      // Scrolling inside the popover itself (e.g. the full emoji picker's
      // scrollable grid) shouldn't dismiss it — only scrolling the page/thread
      // behind it should.
      if (popoverRef.current?.contains(e.target)) return;
      setIsOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleDismiss);
    // capture:true — scroll events don't bubble, so this is needed to catch
    // scrolling on any nested scrollable ancestor (the message thread).
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) setShowFullPicker(false);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const tRect = triggerRef.current.getBoundingClientRect();
    const pRect = popoverRef.current.getBoundingClientRect();

    // Center under/over the trigger by default, then clamp within the
    // viewport — this is what actually prevents the popover (wide, ~320px)
    // from clipping off either edge on a narrow mobile screen, unlike a
    // binary left/right flip which can't help when there isn't enough room
    // on *either* side.
    let left = tRect.left + tRect.width / 2 - pRect.width / 2;
    left = Math.min(left, window.innerWidth - pRect.width - PICKER_PADDING_PX);
    left = Math.max(PICKER_PADDING_PX, left);

    let top = tRect.top - pRect.height - 8; // open upward by default
    if (top < PICKER_PADDING_PX) {
      top = tRect.bottom + 8; // flip down if there's no room above
    }

    setPosition({ top, left });
  }, [isOpen, showFullPicker]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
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
      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className={`fixed z-50 border border-stone-200/60 bg-card-base shadow-premium-lg ${
              showFullPicker ? 'rounded-xl p-3' : 'flex items-center gap-1.5 rounded-full px-3 py-2'
            }`}
            style={{ top: position.top, left: position.left }}
          >
            {showFullPicker ? (
              <EmojiPickerPopover
                onSelect={(emoji) => {
                  onSelect(emoji);
                  setIsOpen(false);
                }}
              />
            ) : (
              <>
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
                <button
                  type="button"
                  onClick={() => setShowFullPicker(true)}
                  aria-label="More emoji"
                  title="More emoji"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export function EditTextarea({ initialValue, onSave, onCancel }) {
  const textareaRef = useRef(null);
  const [draft, setDraft] = useState(initialValue);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, []);

  function handleInput(e) {
    const el = e.target;
    setDraft(el.value);
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }

  async function handleSave() {
    if (isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      await onSave(draft.trim());
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to save edit');
      setIsSaving(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  }

  return (
    <div className="flex w-full min-w-[240px] flex-col gap-1.5">
      <textarea
        ref={textareaRef}
        rows={1}
        maxLength={5000}
        value={draft}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        disabled={isSaving}
        className="max-h-[120px] min-h-[40px] w-full resize-none rounded-lg border border-stone-200/60 bg-card-base px-3 py-2 text-sm text-ink-primary focus:border-accent-warm focus:outline-none"
      />
      {error && <p className="text-xs text-semantic-error">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="flex min-h-[44px] items-center rounded-lg bg-accent-warm px-3 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-warm-surface disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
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
  onEditMessage,
  onExtractTask,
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
  const [isEditing, setIsEditing] = useState(false);
  const longPressTimerRef = useRef(null);
  const longPressStartRef = useRef(null);

  function openMenuAt(x, y) {
    setMenu({ open: true, x, y });
  }

  function closeMenu() {
    setMenu((m) => (m.open ? { ...m, open: false } : m));
  }

  function handleContextMenu(e) {
    if (isEditing) return;
    e.preventDefault();
    openMenuAt(e.clientX, e.clientY);
  }

  function handleTouchStart(e) {
    if (isEditing) return;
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

        {onReactionToggle && !isEditing && (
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

        {isEditing ? (
          <EditTextarea
            initialValue={message.content || ''}
            onSave={(content) => onEditMessage(message.id, content).then(() => setIsEditing(false))}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          hasText && (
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
          )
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
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                    isMine
                      ? 'border-accent-warm/40 bg-accent-warm/10 text-accent-warm'
                      : 'border-stone-200/60 bg-warm-surface text-ink-muted hover:bg-stone-100'
                  }`}
                >
                  <span className="text-sm leading-none">{emoji}</span>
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
          {message.editedAt && (
            <span className="text-[10px] text-ink-muted">(edited)</span>
          )}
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
        onEdit={onEditMessage ? () => setIsEditing(true) : undefined}
        onExtractTask={onExtractTask}
        onClose={closeMenu}
      />
    </div>
  );
}

export default MessageBubble;
