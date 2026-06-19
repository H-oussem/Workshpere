import useCallsStore from '../../store/callsStore';

function formatCallStartError(error) {
  if (error === 'Call server unreachable') {
    return 'Realtime server disconnected during call. Check the green socket dot and retry.';
  }
  return error;
}

function CallStartErrorBanner() {
  const callState = useCallsStore((s) => s.callState);
  const error = useCallsStore((s) => s.error);
  const clearCallError = useCallsStore((s) => s.clearCallError);

  if (callState !== 'idle' || !error) return null;

  return (
    <div className="fixed bottom-6 left-1/2 z-[60] w-[min(100%-2rem,36rem)] -translate-x-1/2 animate-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-semantic-error/30 bg-card-base px-4 py-3 shadow-premium-md">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-semantic-error">Call Failed</p>
          <p className="text-xs text-ink-muted">{formatCallStartError(error)}</p>
        </div>
        <button
          type="button"
          onClick={clearCallError}
          className="shrink-0 rounded-full border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

export default CallStartErrorBanner;
