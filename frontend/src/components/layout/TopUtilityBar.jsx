import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import NavIcon from './NavIcon';

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/messages': 'Messages',
  '/projects': 'Projects',
  '/calendar': 'Calendar',
  '/directory': 'Directory',
  '/settings': 'Settings',
  '/settings/profile': 'Profile',
  '/settings/notifications': 'Notifications',
  '/settings/workspace': 'Workspace',
  '/settings/members': 'Members',
};

function getPageTitle(pathname) {
  if (pathname.startsWith('/projects/') && pathname !== '/projects') {
    return 'Project';
  }
  return PAGE_TITLES[pathname] || 'WorkSphere';
}

function getCreateLabel(pathname) {
  if (pathname.startsWith('/messages')) return 'New Message';
  if (pathname.startsWith('/projects')) return 'New Project';
  if (pathname.startsWith('/calendar')) return 'New Event';
  if (pathname.startsWith('/directory')) return 'Add Member';
  if (pathname.startsWith('/settings')) return 'New Setting';
  return 'Create';
}

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function TopUtilityBar({ title }) {
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const user = useAuthStore((state) => state.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const pageTitle = title || getPageTitle(location.pathname);
  const createLabel = getCreateLabel(location.pathname);
  const initials = getInitials(user?.name);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-stone-200/60 bg-card-base px-6">
      <h1 className="font-display text-lg font-semibold text-ink-primary">{pageTitle}</h1>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg bg-warm-surface px-3 py-1.5 text-sm text-ink-muted transition-colors hover:text-ink-primary"
        >
          <NavIcon name="search" className="h-4 w-4" />
          <span>Search...</span>
          <kbd className="rounded border border-stone-200/60 bg-card-base px-1.5 py-0.5 text-xs">⌘K</kbd>
        </button>

        <button
          type="button"
          className="relative rounded-lg p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
          aria-label="Notifications"
        >
          <NavIcon name="bell" className="h-5 w-5" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent-warm" />
        </button>

        <button
          type="button"
          onClick={
            location.pathname.startsWith('/messages')
              ? () => useMessagesStore.getState().openNewMessageModal()
              : undefined
          }
          className="rounded-lg bg-accent-warm px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          + {createLabel}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary transition-colors hover:bg-warm-surface/80"
            aria-label="User menu"
            aria-expanded={menuOpen}
          >
            {initials}
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-44 animate-fade-in rounded-lg border border-stone-200/60 bg-card-base py-1 shadow-dropdown">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings/profile');
                }}
                className="flex w-full px-4 py-2 text-left text-sm text-ink-primary transition-colors hover:bg-warm-surface"
              >
                Profile
              </button>
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                className="flex w-full px-4 py-2 text-sm text-ink-primary transition-colors hover:bg-warm-surface"
              >
                Settings
              </Link>
              <div className="my-1 border-t border-stone-200/60" />
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full px-4 py-2 text-left text-sm text-semantic-error transition-colors hover:bg-warm-surface"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default TopUtilityBar;
