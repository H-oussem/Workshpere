import useCallsStore from '../../store/callsStore';

function MicDeniedIcon() {
  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-semantic-error/10">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="h-6 w-6 text-semantic-error"
        aria-hidden="true"
      >
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="h-8 w-0.5 rotate-45 bg-semantic-error" />
      </span>
    </div>
  );
}

function CallPermissionCard() {
  const callState = useCallsStore((s) => s.callState);
  const retryPermission = useCallsStore((s) => s.retryPermission);
  const cancelPermissionDenied = useCallsStore((s) => s.cancelPermissionDenied);

  if (callState !== 'PERMISSION_DENIED') return null;

  return (
    <div className="fixed bottom-6 right-6 z-[60] w-80 max-w-[calc(100vw-2rem)] animate-slide-up rounded-2xl border border-stone-200/60 bg-card-base p-5 shadow-premium-md">
      <div className="flex gap-3">
        <MicDeniedIcon />
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-semibold text-ink-primary">
            Microphone Access Required
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Please allow microphone access to make calls.
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={retryPermission}
          className="flex-1 rounded-full bg-accent-warm px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={cancelPermissionDenied}
          className="flex-1 rounded-full border border-stone-200/60 bg-warm-surface px-4 py-2.5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-canvas"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default CallPermissionCard;
