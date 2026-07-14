import { useEffect } from 'react';

function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = false,
  isLoading = false,
  loadingLabel = 'Deleting…',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape' && !isLoading) onCancel();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/40 p-4"
      onClick={isLoading ? undefined : onCancel}
      role="presentation"
    >
      <div
        className="w-full max-w-sm rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-lg animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
      >
        <h2
          id="confirm-dialog-title"
          className="font-display text-lg font-semibold text-ink-primary"
        >
          {title}
        </h2>
        <p id="confirm-dialog-message" className="mt-2 text-sm text-ink-muted">
          {message}
        </p>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 rounded-lg border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              isDestructive
                ? 'bg-semantic-error hover:opacity-90'
                : 'bg-accent-warm hover:bg-accent-hover'
            }`}
          >
            {isLoading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
