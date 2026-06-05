import { NavLink } from 'react-router-dom';
import useAuthStore from '../../store/authStore';

const BASE_LINK_CLASS =
  'block text-sm text-ink-muted hover:text-ink-primary hover:bg-warm-surface/50 px-3 py-2 rounded-lg transition-all';

const NAV_LINKS = [
  { label: 'Profile', to: '/settings/profile' },
  { label: 'Notifications', to: '/settings/notifications' },
  { label: 'Workspace', to: '/settings/workspace', adminOnly: true },
  { label: 'Members', to: '/settings/members', adminOnly: true },
];

function SettingsSubSidebar() {
  const user = useAuthStore((state) => state.user);

  return (
    <div className="flex flex-col p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
        Settings
      </h2>
      <nav className="flex flex-col">
        {NAV_LINKS.filter((link) => !link.adminOnly || user?.role === 'ADMIN').map(
          (link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                isActive
                  ? `${BASE_LINK_CLASS} bg-warm-surface font-medium text-accent-warm`
                  : BASE_LINK_CLASS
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

export default SettingsSubSidebar;
