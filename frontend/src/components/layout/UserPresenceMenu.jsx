import useAuthStore from '../../store/authStore';
import { formatPresenceLabel, PRESENCE_STATUS_COLORS } from '../../utils/presenceDisplay';

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatRole(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function UserPresenceMenu({ expanded }) {
  const user = useAuthStore((state) => state.user);

  const initials = getInitials(user?.name);
  const displayRole = formatRole(user?.role);
  const statusLabel = formatPresenceLabel(user?.status);
  const statusColor = PRESENCE_STATUS_COLORS[user?.status] || PRESENCE_STATUS_COLORS.OFFLINE;

  return (
    <div
      className={`mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 ${
        expanded ? '' : 'justify-center px-0'
      }`}
      aria-label={`${user?.name || 'User'}, ${statusLabel}`}
    >
      <div className="relative shrink-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary">
          {initials}
        </div>
        <span
          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
          title={statusLabel}
        />
      </div>
      {expanded && (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-primary">{user?.name || 'User'}</p>
          <p className="truncate text-xs text-ink-muted">
            {displayRole} · {statusLabel}
          </p>
        </div>
      )}
    </div>
  );
}

export default UserPresenceMenu;
