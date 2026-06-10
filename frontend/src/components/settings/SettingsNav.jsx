import { NavLink } from 'react-router-dom';
import useAuthStore from '../../store/authStore';

const TAB_BASE =
  'shrink-0 px-3 py-2 text-sm text-ink-muted transition-colors hover:text-ink-primary';
const TAB_ACTIVE = 'border-b-2 border-accent-warm font-medium text-accent-warm';

const NAV_LINKS = [
  { label: 'Profile', to: '/settings/profile' },
  { label: 'Notifications', to: '/settings/notifications' },
  { label: 'Workspace', to: '/settings/workspace', adminOnly: true },
  { label: 'Members', to: '/settings/members', adminOnly: true },
];

function SettingsNav() {
  const user = useAuthStore((state) => state.user);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/60 px-6 py-4">
      <h1 className="font-display text-lg font-semibold text-ink-primary">Settings</h1>
      <nav className="flex flex-wrap gap-1 overflow-x-auto">
        {NAV_LINKS.filter((link) => !link.adminOnly || user?.role === 'ADMIN').map(
          (link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                isActive ? `${TAB_BASE} ${TAB_ACTIVE}` : TAB_BASE
              }
            >
              {link.label}
            </NavLink>
          )
        )}
      </nav>
    </div>
  );
}

export default SettingsNav;
