import useCallsHistoryStore from '../../store/callsHistoryStore';
import useCallsStore from '../../store/callsStore';
import useMessagesStore from '../../store/messagesStore';

const SKELETON_COUNT = 3;

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatDuration(seconds) {
  if (seconds == null || seconds < 1) return '';
  if (seconds < 60) return `${seconds}s call`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}s call` : `${mins}m call`;
}

function getStatusLabel(call) {
  switch (call.status) {
    case 'COMPLETED':
      return formatDuration(call.duration) || 'Completed';
    case 'MISSED':
      return 'Missed';
    case 'DECLINED':
      return 'Declined';
    case 'FAILED':
      return 'Failed';
    default:
      return call.status || 'Call';
  }
}

function RecentCallsSection() {
  const calls = useCallsHistoryStore((s) => s.calls);
  const isLoading = useCallsHistoryStore((s) => s.isLoading);
  const openDm = useMessagesStore((s) => s.openDm);
  const initiateCall = useCallsStore((s) => s.initiateCall);
  const isCallActive = useCallsStore((s) => s.isCallActive);

  if (isLoading && calls.length === 0) {
    return (
      <div className="mt-2 border-t border-stone-200/60 pt-2">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
          Recent Calls
        </p>
        <div className="flex flex-col gap-1 px-1">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className="flex animate-pulse items-center gap-3 rounded-lg px-3 py-2">
              <div className="h-8 w-8 rounded-full bg-stone-100" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/3 rounded bg-stone-100" />
                <div className="h-2 w-1/3 rounded bg-stone-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (calls.length === 0) return null;

  async function handleCallClick(peerId) {
    if (!peerId) return;
    await openDm(peerId);
  }

  function handleCallBack(e, peer) {
    e.stopPropagation();
    if (!peer?.id || isCallActive()) return;
    initiateCall(peer.id, peer.name);
  }

  return (
    <div className="mt-2 border-t border-stone-200/60 pt-2">
      <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
        Recent Calls
      </p>
      <ul className="flex flex-col gap-0.5 px-1 pb-2">
        {calls.map((call) => {
          const peer = call.peer;
          const initials = getInitials(peer?.name);
          const statusLabel = getStatusLabel(call);
          const isMissed = call.status === 'MISSED';

          return (
            <li key={call.id}>
              <div className="flex w-full items-center gap-1 rounded-lg px-1 py-0.5 transition-colors hover:bg-warm-surface">
                <button
                  type="button"
                  onClick={() => handleCallClick(peer?.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary">
                    {peer?.avatar ? (
                      <img
                        src={peer.avatar}
                        alt={peer.name}
                        className="h-8 w-8 rounded-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-ink-primary">
                        {peer?.name || 'Unknown'}
                      </span>
                      <span className="shrink-0 text-[10px] text-ink-muted">
                        {call.direction === 'outgoing' ? '↗' : '↙'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs ${isMissed ? 'text-semantic-error' : 'text-ink-muted'}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="text-[10px] text-ink-muted">
                        {formatRelativeTime(call.createdAt)}
                      </span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleCallBack(e, peer)}
                  disabled={isCallActive()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={`Call back ${peer?.name || 'user'}`}
                  title="Call back"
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
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default RecentCallsSection;
