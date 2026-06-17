import useSocketStore from '../../store/socketStore';

const STATUS_STYLES = {
  connected: 'bg-status-available',
  connecting: 'bg-amber-400 animate-pulse',
  disconnected: 'bg-status-offline',
  error: 'bg-semantic-error',
  idle: 'bg-stone-300',
};

const STATUS_LABELS = {
  connected: 'Realtime connected',
  connecting: 'Connecting to server…',
  disconnected: 'Realtime disconnected',
  error: 'Realtime connection error',
  idle: 'Realtime idle',
};

function SocketStatusDot() {
  const status = useSocketStore((s) => s.status);
  const error = useSocketStore((s) => s.error);
  const dotClass = STATUS_STYLES[status] || STATUS_STYLES.idle;
  const label = error ? `${STATUS_LABELS.error}: ${error}` : STATUS_LABELS[status] || STATUS_LABELS.idle;

  return (
    <span
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`}
      title={label}
      aria-label={label}
      role="status"
    />
  );
}

export default SocketStatusDot;
