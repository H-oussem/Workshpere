import useAuthStore from '../../store/authStore';

function formatDuration(seconds) {
  if (seconds == null || seconds < 1) return '';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function PhoneIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function getCallEventLabel({ callLog, isOutgoing }) {
  const peer = isOutgoing ? callLog.receiver : callLog.initiator;
  const peerName = peer?.name || 'Unknown';
  const duration = formatDuration(callLog.duration);

  switch (callLog.status) {
    case 'COMPLETED':
      return isOutgoing
        ? `You called ${peerName}${duration ? ` · ${duration}` : ''}`
        : `${peerName} called you${duration ? ` · ${duration}` : ''}`;
    case 'MISSED':
      return isOutgoing ? `${peerName} didn't answer` : `Missed call from ${peerName}`;
    case 'DECLINED':
      return isOutgoing ? `${peerName} declined` : 'You declined';
    case 'FAILED':
      return 'Call failed';
    default:
      return 'Voice call';
  }
}

function CallSystemMessage({ item }) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const callLog = item.callLog;

  if (!callLog) {
    return (
      <div className="flex justify-center py-1">
        <span className="text-xs text-ink-muted">Voice call</span>
      </div>
    );
  }

  const isOutgoing = Number(currentUserId) === Number(callLog.initiatorId);
  const label = getCallEventLabel({ callLog, isOutgoing });
  const isMissed = callLog.status === 'MISSED';

  return (
    <div className="flex justify-center py-1">
      <div
        className={`inline-flex items-center gap-1.5 rounded-full border border-stone-200/60 bg-warm-surface/80 px-3 py-1 text-xs ${
          isMissed ? 'text-semantic-error' : 'text-ink-muted'
        }`}
      >
        <PhoneIcon />
        <span>{label}</span>
      </div>
    </div>
  );
}

export default CallSystemMessage;

export function getCallEventPreview(message) {
  const callLog = message?.callLog;
  if (!callLog) return 'Voice call';

  switch (callLog.status) {
    case 'COMPLETED': {
      const duration = formatDuration(callLog.duration);
      return duration ? `Voice call · ${duration}` : 'Voice call';
    }
    case 'MISSED':
      return 'Missed voice call';
    case 'DECLINED':
      return 'Declined call';
    case 'FAILED':
      return 'Call failed';
    default:
      return 'Voice call';
  }
}
