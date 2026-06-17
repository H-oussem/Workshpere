import UserAvatar from './UserAvatar';

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

const STATUS_DOT_SIZE = {
  sm: 'h-2 w-2 border',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
};

function AvatarWithPresence({
  user,
  size = 'md',
  className = '',
  onClick,
  showPresence = true,
}) {
  const statusColor = STATUS_COLORS[user?.status] || STATUS_COLORS.OFFLINE;
  const dotSize = STATUS_DOT_SIZE[size] || STATUS_DOT_SIZE.md;

  return (
    <div className={`relative shrink-0 ${className}`.trim()}>
      <UserAvatar user={user} size={size} onClick={onClick} />
      {showPresence && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-card-base ${dotSize} ${statusColor}`}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export default AvatarWithPresence;
