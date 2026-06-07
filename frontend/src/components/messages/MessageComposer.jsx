import { useCallback, useRef } from 'react';

const MAX_LENGTH = 5000;

function MessageComposer({ onSend, isSending, isReadOnly }) {
  const textareaRef = useRef(null);

  const handleSend = useCallback(async () => {
    const textarea = textareaRef.current;
    if (!textarea || isReadOnly || isSending) return;

    const content = textarea.value.trim();
    if (!content) return;

    textarea.value = '';
    textarea.style.height = 'auto';
    await onSend(content);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [onSend, isReadOnly, isSending]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e) => {
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  if (isReadOnly) {
    return (
      <div className="border-t border-stone-200/60 bg-warm-surface/50 px-4 py-3">
        <p className="text-center text-sm text-ink-muted">
          This is an announcement channel. Only admins and managers can post here.
        </p>
      </div>
    );
  }

  return (
    <div className="border-t border-stone-200/60 bg-card-base px-4 py-3">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={MAX_LENGTH}
          placeholder="Type a message..."
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          className="max-h-[120px] min-h-[40px] flex-1 resize-none rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-warm focus:outline-none"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSend}
          disabled={isSending}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-warm text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default MessageComposer;
