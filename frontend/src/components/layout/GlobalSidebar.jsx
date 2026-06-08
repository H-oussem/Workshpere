import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import useWorkspaceStore, { selectWorkspaceName } from '../../store/workspaceStore';
import NavIcon from './NavIcon';

const NAV_ITEMS = [
  { label: 'Dashboard', icon: 'dashboard', to: '/dashboard' },
  { label: 'Messages', icon: 'messages', to: '/messages' },
  { label: 'Projects', icon: 'projects', to: '/projects' },
  { label: 'Calendar', icon: 'calendar', to: '/calendar' },
  { label: 'Directory', icon: 'directory', to: '/directory' },
];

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

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

function getStatusColor(status) {
  return STATUS_COLORS[status] || STATUS_COLORS.OFFLINE;
}

function GlobalSidebar() {
  const [expanded, setExpanded] = useState(false);
  const user = useAuthStore((state) => state.user);
  const workspaceName = useWorkspaceStore(selectWorkspaceName);
  const channels = useMessagesStore((state) => state.channels);
  const totalUnread = channels.reduce((sum, channel) => sum + (channel.unreadCount || 0), 0);

  const initials = getInitials(user?.name);
  const displayRole = formatRole(user?.role);

  return (
    <aside
      className={`relative flex shrink-0 flex-col border-r border-stone-200/60 bg-card-base transition-all duration-200 ${
        expanded ? 'w-64' : 'w-20'
      }`}
    >
      <div className={`flex h-14 items-center border-b border-stone-200/60 ${expanded ? 'px-5' : 'justify-center'}`}>
        {expanded ? (
          <span className="font-display text-lg font-semibold text-ink-primary">
            {workspaceName}
            <span className="text-accent-warm">.</span>
          </span>
        ) : (
          <span className="font-display text-xl font-bold text-accent-warm">
            {workspaceName.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2 py-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            title={!expanded ? item.label : undefined}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-l-2 border-accent-warm bg-warm-surface text-accent-warm'
                  : 'border-l-2 border-transparent text-ink-muted hover:bg-warm-surface/50 hover:text-ink-primary'
              } ${expanded ? '' : 'justify-center px-0'}`
            }
          >
            <span className="relative shrink-0">
              <NavIcon name={item.icon} />
              {item.icon === 'messages' && totalUnread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-warm px-1 text-[10px] font-semibold text-white">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </span>
            {expanded && (
              <span className="flex flex-1 items-center justify-between gap-2">
                <span>{item.label}</span>
                {item.icon === 'messages' && totalUnread > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-warm px-1.5 text-xs font-semibold text-white">
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </span>
                )}
              </span>
            )}
            {!expanded && (
              <span className="pointer-events-none absolute left-full z-50 ml-2 hidden whitespace-nowrap rounded-md bg-ink-primary px-2 py-1 text-xs text-white group-hover:block">
                {item.label}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="flex flex-col gap-1 border-t border-stone-200/60 px-2 py-3">
        <NavLink
          to="/settings"
          title={!expanded ? 'Settings' : undefined}
          className={({ isActive }) =>
            `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'border-l-2 border-accent-warm bg-warm-surface text-accent-warm'
                : 'border-l-2 border-transparent text-ink-muted hover:bg-warm-surface/50 hover:text-ink-primary'
            } ${expanded ? '' : 'justify-center px-0'}`
          }
        >
          <NavIcon name="settings" />
          {expanded && <span>Settings</span>}
          {!expanded && (
            <span className="pointer-events-none absolute left-full z-50 ml-2 hidden whitespace-nowrap rounded-md bg-ink-primary px-2 py-1 text-xs text-white group-hover:block">
              Settings
            </span>
          )}
        </NavLink>

        <div
          className={`mt-1 flex items-center gap-3 rounded-lg px-3 py-2 ${expanded ? '' : 'justify-center px-0'}`}
        >
          <div className="relative shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary">
              {initials}
            </div>
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${getStatusColor(user?.status)}`}
            />
          </div>
          {expanded && (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink-primary">{user?.name || 'User'}</p>
              <p className="truncate text-xs text-ink-muted">{displayRole}</p>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="absolute -right-3 top-16 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-stone-200/60 bg-card-base text-ink-muted shadow-card transition-colors hover:text-ink-primary"
        aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        <NavIcon name={expanded ? 'chevronLeft' : 'chevronRight'} className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}

export default GlobalSidebar;
