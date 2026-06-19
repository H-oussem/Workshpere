import useCallsStore from '../../store/callsStore';
import useSocketStore from '../../store/socketStore';

function CallButton({ peerId, peerName, disabled = false }) {
  const callState = useCallsStore((s) => s.callState);
  const initiateCall = useCallsStore((s) => s.initiateCall);
  const isCallActive = useCallsStore((s) => s.isCallActive);
  const socketStatus = useSocketStore((s) => s.status);
  const isSocketConnected = socketStatus === 'connected';

  const disconnectedTitle = 'Realtime disconnected — calls unavailable';
  const isDisabled =
    disabled ||
    isCallActive() ||
    callState === 'PERMISSION_DENIED' ||
    !isSocketConnected;

  function handleClick() {
    if (isDisabled || !peerId) return;
    initiateCall(peerId, peerName);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200/60 text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm disabled:cursor-not-allowed disabled:opacity-50"
      aria-label={
        isSocketConnected
          ? `Call ${peerName || 'user'}`
          : disconnectedTitle
      }
      title={isSocketConnected ? 'Voice call' : disconnectedTitle}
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
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    </button>
  );
}

export default CallButton;
