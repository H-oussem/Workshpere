import useCallsStore from '../../store/callsStore';

function formatConnectionFailedTitle(error) {
  if (error === 'Connection timed out') return 'Connection timed out';
  return 'Call connection failed';
}

function formatConnectionFailedMessage(error) {
  if (error === 'Peer connection failed') {
    return 'Voice connection could not be established. Try again.';
  }
  if (error === 'Connection timed out') {
    return 'The call took too long to connect. Try again.';
  }
  return error || 'Connection failed. Try again.';
}

function CallConnectionFailedBanner() {
  const callState = useCallsStore((s) => s.callState);
  const error = useCallsStore((s) => s.error);
  const retryConnection = useCallsStore((s) => s.retryConnection);
  const endCall = useCallsStore((s) => s.endCall);

  if (callState !== 'CONNECTION_FAILED') return null;

  return (
    <div className="fixed bottom-6 left-1/2 z-[60] w-[min(100%-2rem,36rem)] -translate-x-1/2 animate-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-semantic-error/30 bg-card-base px-4 py-3 shadow-premium-md">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-semantic-error">
            {formatConnectionFailedTitle(error)}
          </p>
          <p className="text-xs text-ink-muted">{formatConnectionFailedMessage(error)}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={retryConnection}
            className="rounded-full bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={endCall}
            className="rounded-full border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
          >
            End
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallConnectionFailedBanner;
