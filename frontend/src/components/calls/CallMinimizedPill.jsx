import { useEffect, useState } from 'react';
import UserAvatar from '../shared/UserAvatar';
import useCallsStore from '../../store/callsStore';
import { formatCallDuration } from '../../utils/callDisplay';

function CallMinimizedPill() {
  const callState = useCallsStore((s) => s.callState);
  const isMinimized = useCallsStore((s) => s.isMinimized);
  const peer = useCallsStore((s) => s.peer);
  const startedAt = useCallsStore((s) => s.startedAt);
  const setMinimized = useCallsStore((s) => s.setMinimized);
  const endCall = useCallsStore((s) => s.endCall);

  const [elapsed, setElapsed] = useState('00:00');

  const isVisible =
    isMinimized && (callState === 'connecting' || callState === 'active');

  useEffect(() => {
    if (callState !== 'active' || !startedAt) return undefined;

    const tick = () => setElapsed(formatCallDuration(Date.now() - startedAt));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [callState, startedAt]);

  if (!isVisible) return null;

  const timerLabel = callState === 'connecting' ? 'Connecting…' : elapsed;

  return (
    <div className="fixed bottom-6 left-1/2 z-[60] w-[min(100%-2rem,20rem)] -translate-x-1/2 animate-slide-up">
      <div className="flex items-center gap-3 rounded-2xl border border-stone-200/60 bg-card-base px-4 py-3 shadow-premium-md">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <UserAvatar user={peer} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-primary">
              {peer?.name || 'Call'}
            </p>
            <p className="text-xs text-ink-muted">{timerLabel}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={endCall}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-semantic-error text-white transition-colors hover:opacity-90"
          aria-label="End call"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default CallMinimizedPill;
