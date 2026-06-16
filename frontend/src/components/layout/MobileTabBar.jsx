import { NavLink } from 'react-router-dom';
import useMessagesStore from '../../store/messagesStore';
import NavIcon from './NavIcon';

const NAV_ITEMS = [
  { label: 'Dashboard', icon: 'dashboard', to: '/dashboard' },
  { label: 'Messages', icon: 'messages', to: '/messages' },
  { label: 'Projects', icon: 'projects', to: '/projects' },
  { label: 'Calendar', icon: 'calendar', to: '/calendar' },
  { label: 'Directory', icon: 'directory', to: '/directory' },
];

function MobileTabBar() {
  const channels = useMessagesStore((state) => state.channels);
  const totalUnread = channels.reduce((sum, channel) => sum + (channel.unreadCount || 0), 0);

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 flex border-t border-stone-200/60 bg-card-base lg:hidden"
      aria-label="Main navigation"
    >
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium transition-colors ${
              isActive ? 'text-accent-warm' : 'text-ink-muted'
            }`
          }
        >
          <span className="relative">
            <NavIcon name={item.icon} className="h-5 w-5" />
            {item.icon === 'messages' && totalUnread > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-warm px-1 text-[9px] font-semibold text-white">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </span>
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default MobileTabBar;
