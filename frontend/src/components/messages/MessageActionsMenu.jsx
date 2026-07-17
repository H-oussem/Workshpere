import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QUICK_REACTIONS } from '../../utils/reactions';
import EmojiPickerPopover from './EmojiPickerPopover';

const MENU_PADDING_PX = 16;

function ReplyIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}

function CopyIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function EditIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function PinIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v3.76" />
    </svg>
  );
}

function ExtractTaskIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  );
}

function DeleteIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger = false }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors ${
        danger ? 'text-semantic-error hover:bg-semantic-error/5' : 'text-ink-primary hover:bg-warm-surface'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {label}
    </button>
  );
}

function MessageActionsMenu({
  open,
  x,
  y,
  message,
  currentUserId,
  canPin = false,
  isPinned = false,
  canDelete = false,
  onReactionToggle,
  onPinToggle,
  onDelete,
  onReply,
  onEdit,
  onExtractTask,
  onClose,
}) {
  const menuRef = useRef(null);
  const [position, setPosition] = useState({ top: y, left: x });
  const [showFullPicker, setShowFullPicker] = useState(false);

  useEffect(() => {
    if (!open) setShowFullPicker(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();

    // When the click is in the right half of the screen (own messages,
    // right-aligned), anchor the menu's right edge to the click point so it
    // opens leftward — otherwise it hugs the right edge of the viewport.
    let left = x > window.innerWidth / 2 ? x - rect.width : x;
    left = Math.min(left, window.innerWidth - rect.width - MENU_PADDING_PX);
    left = Math.max(MENU_PADDING_PX, left);

    let top = y;
    if (top + rect.height > window.innerHeight - MENU_PADDING_PX) {
      top = y - rect.height; // flip above the click/tap point
    }
    top = Math.max(MENU_PADDING_PX, top);

    setPosition({ top, left });
  }, [open, x, y, showFullPicker]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    function handleScroll(e) {
      // Scrolling inside the menu itself (e.g. the full emoji picker's
      // scrollable grid) shouldn't close it — only scrolling the page/thread
      // behind it should.
      if (menuRef.current?.contains(e.target)) return;
      onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', onClose);
    // capture:true — scroll events don't bubble, so this is needed to catch
    // scrolling on any nested scrollable ancestor (e.g. the message thread).
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const myReaction = message.reactions?.find((r) => Number(r.userId) === Number(currentUserId));
  const hasText = Boolean(message.content?.trim());
  const isCallEvent = message.type === 'CALL_EVENT';
  const isOwn = Number(message.senderId ?? message.sender?.id) === Number(currentUserId);

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[60]"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
        onWheel={onClose}
      />
      <div
        ref={menuRef}
        className="fixed z-[61] min-w-[190px] rounded-xl border border-stone-200/60 bg-card-base py-1 shadow-premium-lg"
        style={{ top: position.top, left: position.left }}
        role="menu"
      >
        <div className="border-b border-stone-200/60 px-2 py-2">
          {showFullPicker ? (
            <EmojiPickerPopover
              onSelect={(emoji) => {
                onReactionToggle?.(message.id, emoji);
                onClose();
              }}
            />
          ) : (
            <div className="flex items-center justify-center gap-1">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReactionToggle?.(message.id, emoji);
                    onClose();
                  }}
                  aria-label={`React with ${emoji}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 ${
                    myReaction?.emoji === emoji ? 'bg-accent-warm/10' : ''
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
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {!isCallEvent && onReply && (
          <MenuItem
            icon={ReplyIcon}
            label="Reply"
            onClick={() => {
              onReply();
              onClose();
            }}
          />
        )}

        {isOwn && hasText && !isCallEvent && onEdit && (
          <MenuItem
            icon={EditIcon}
            label="Edit message"
            onClick={() => {
              onEdit();
              onClose();
            }}
          />
        )}

        {hasText && !isCallEvent && onExtractTask && (
          <MenuItem
            icon={ExtractTaskIcon}
            label="Extract task"
            onClick={() => {
              onExtractTask(message.id);
              onClose();
            }}
          />
        )}

        {hasText && (
          <MenuItem
            icon={CopyIcon}
            label="Copy"
            onClick={() => {
              navigator.clipboard.writeText(message.content);
              onClose();
            }}
          />
        )}

        {canPin && onPinToggle && (
          <MenuItem
            icon={PinIcon}
            label={isPinned ? 'Unpin message' : 'Pin message'}
            onClick={() => {
              onPinToggle(message.id, isPinned);
              onClose();
            }}
          />
        )}

        {canDelete && onDelete && (
          <MenuItem
            icon={DeleteIcon}
            label="Delete message"
            danger
            onClick={() => {
              onDelete(message.id);
              onClose();
            }}
          />
        )}
      </div>
    </>,
    document.body
  );
}

export default MessageActionsMenu;
