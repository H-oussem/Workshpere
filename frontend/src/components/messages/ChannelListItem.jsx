import { getChannelSubtitle, getChannelTitle, getDmPeer } from '../../utils/channelDisplay';

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function ChannelListItem({ channel, currentUserId, isActive, onSelect }) {
  const title = getChannelTitle(channel, currentUserId);
  const subtitle = getChannelSubtitle(channel, currentUserId);
  const peer = channel.type === 'DM' ? getDmPeer(channel, currentUserId) : null;
  const isPeerSuspended = peer?.membershipStatus === 'SUSPENDED';
  const statusColor = isPeerSuspended
    ? 'bg-semantic-warning'
    : STATUS_COLORS[peer?.status] || STATUS_COLORS.OFFLINE;
  const unreadCount = channel.unreadCount || 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(channel.id)}
      className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
        isActive
          ? 'bg-warm-surface text-ink-primary'
          : 'text-ink-muted hover:bg-warm-surface/60 hover:text-ink-primary'
      }`}
    >
      <div className="relative shrink-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary">
          {channel.type === 'DM' ? getInitials(peer?.name || title) : title.slice(0, 2).toUpperCase()}
        </div>
        {peer && (
          <span
            title={isPeerSuspended ? 'Suspended' : undefined}
            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p
            className={`truncate text-sm text-ink-primary ${
              unreadCount > 0 ? 'font-semibold' : 'font-medium'
            }`}
          >
            {title}
          </p>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent-warm px-1.5 text-xs font-semibold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </div>
        <p className={`truncate text-xs ${unreadCount > 0 ? 'font-medium text-ink-primary' : 'text-ink-muted'}`}>
          {subtitle}
        </p>
      </div>
    </button>
  );
}

export default ChannelListItem;
