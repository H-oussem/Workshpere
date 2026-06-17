import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import useNotificationsStore from '../../store/notificationsStore';
import useCalendarStore from '../../store/calendarStore';
import useProjectsStore from '../../store/projectsStore';
import NotificationPanel from '../notifications/NotificationPanel';
import SearchModal from '../messages/SearchModal';
import { canManageCalendarEvents } from '../../utils/eventDisplay';
import { canManageProjects } from '../../utils/projectPermissions';
import NavIcon from './NavIcon';
import UserAvatar from '../shared/UserAvatar';
import SocketStatusDot from './SocketStatusDot';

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

function TopUtilityBar({ title }) {
  const location = useLocation();
  const navigate = useNavigate();
  const projectIdMatch = location.pathname.match(/^\/projects\/(\d+)/);
  const projectId = projectIdMatch?.[1];
  const logout = useAuthStore((state) => state.logout);
  const user = useAuthStore((state) => state.user);
  const unreadCount = useNotificationsStore((state) => state.unreadCount);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  const pageTitle = title || getPageTitle(location.pathname);
  const canManage = canManageProjects(user?.role);

  const isProjectsGrid = location.pathname === '/projects';
  const isProjectDetail =
    location.pathname.startsWith('/projects/') && location.pathname !== '/projects';

  let createButton = null;

  if (location.pathname.startsWith('/messages')) {
    createButton = (
      <button
        type="button"
        onClick={() => useMessagesStore.getState().openNewMessageModal()}
        className="rounded-lg bg-accent-warm px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        + New Message
      </button>
    );
  } else if (isProjectsGrid && canManage) {
    createButton = (
      <button
        type="button"
        onClick={() => useProjectsStore.getState().openNewProjectModal()}
        className="rounded-lg bg-accent-warm px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        + New Project
      </button>
    );
  } else if (isProjectDetail && canManage && projectId) {
    createButton = (
      <button
        type="button"
        onClick={() => useProjectsStore.getState().openNewTaskModal(Number(projectId))}
        className="rounded-lg bg-accent-warm px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        + New Task
      </button>
    );
  } else if (
    location.pathname.startsWith('/calendar') &&
    canManageCalendarEvents(user?.role)
  ) {
    createButton = (
      <button
        type="button"
        onClick={() => useCalendarStore.getState().openNewEventModal()}
        className="rounded-lg bg-accent-warm px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        + New Event
      </button>
    );
  }

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    function handleSearchShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    document.addEventListener('keydown', handleSearchShortcut);
    return () => document.removeEventListener('keydown', handleSearchShortcut);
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
          onClick={() => setSearchOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-warm-surface px-3 py-1.5 text-sm text-ink-muted transition-colors hover:text-ink-primary"
        >
          <NavIcon name="search" className="h-4 w-4" />
          <span>Search...</span>
          <kbd className="rounded border border-stone-200/60 bg-card-base px-1.5 py-0.5 text-xs">⌘K</kbd>
        </button>

        <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

        <SocketStatusDot />

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative rounded-lg p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Notifications"
            aria-expanded={notifOpen}
          >
            <NavIcon name="bell" className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent-warm" />
            )}
          </button>
          <NotificationPanel isOpen={notifOpen} onClose={() => setNotifOpen(false)} />
        </div>

        {createButton}

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="overflow-hidden rounded-full transition-opacity hover:opacity-90"
            aria-label="User menu"
            aria-expanded={menuOpen}
          >
            <UserAvatar key={user?.avatar || user?.id} user={user} size="sm" />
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
