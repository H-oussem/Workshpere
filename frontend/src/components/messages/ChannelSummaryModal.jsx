import { useEffect } from 'react';
import useMessagesStore from '../../store/messagesStore';

function ChannelSummaryModal({ isOpen, onClose }) {
  const isSummarizing = useMessagesStore((s) => s.isSummarizing);
  const channelSummary = useMessagesStore((s) => s.channelSummary);
  const error = useMessagesStore((s) => s.error);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/30 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-md animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-5 shadow-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Channel summary"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            Channel summary
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {isSummarizing ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : channelSummary ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary">
            {channelSummary}
          </p>
        ) : (
          <p className="text-sm text-semantic-error">
            {error || 'Could not generate a summary.'}
          </p>
        )}
      </div>
    </div>
  );
}

export default ChannelSummaryModal;
