import CallAvatarPulse from './CallAvatarPulse';
import CallCardShell from './CallCardShell';
import CallOverlayBackdrop from './CallOverlayBackdrop';
import useCallsStore from '../../store/callsStore';

function PhoneIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function PhoneDownIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} rotate-[135deg]`}
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function IncomingCallModal() {
  const callState = useCallsStore((s) => s.callState);
  const peer = useCallsStore((s) => s.peer);
  const acceptingCall = useCallsStore((s) => s.acceptingCall);
  const acceptCall = useCallsStore((s) => s.acceptCall);
  const declineCall = useCallsStore((s) => s.declineCall);
  const cancelCall = useCallsStore((s) => s.cancelCall);

  const isVisible =
    callState === 'incoming' || callState === 'outgoing' || callState === 'dialing';

  if (!isVisible) return null;

  const isOutgoing = callState === 'outgoing' || callState === 'dialing';
  const ringClass = isOutgoing ? 'border-accent-warm/40' : 'border-semantic-success/40';

  function handleCancel() {
    if (isOutgoing) cancelCall();
    else declineCall();
  }

  return (
    <CallOverlayBackdrop>
      <CallCardShell shadow="premium-lg">
        <p className="mb-6 text-center text-xs font-medium uppercase tracking-wide text-ink-muted">
          {isOutgoing ? 'Outgoing Call' : 'Incoming Call'}
        </p>

        <CallAvatarPulse user={peer} size="xl" ringClassName={ringClass} />

        <div className="mt-6 text-center">
          <p className="font-display text-2xl font-semibold text-ink-primary">
            {peer?.name || 'Unknown'}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {isOutgoing ? 'Calling…' : 'is calling you…'}
          </p>
        </div>

        <div className={`mt-8 flex gap-3 ${isOutgoing ? '' : ''}`}>
          <button
            type="button"
            onClick={handleCancel}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-semantic-error px-4 py-4 text-sm font-semibold text-white transition-colors hover:opacity-90"
          >
            <PhoneDownIcon />
            {isOutgoing ? 'Cancel' : 'Decline'}
          </button>
          {!isOutgoing && (
            <button
              type="button"
              onClick={acceptCall}
              disabled={acceptingCall}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-semantic-success px-4 py-4 text-sm font-semibold text-white transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PhoneIcon />
              {acceptingCall ? 'Connecting…' : 'Accept'}
            </button>
          )}
        </div>
      </CallCardShell>
    </CallOverlayBackdrop>
  );
}

export default IncomingCallModal;
