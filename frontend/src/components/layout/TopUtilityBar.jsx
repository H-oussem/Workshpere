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
import { ThemeToggleButton } from '../shared/ThemeToggle';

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
  return PAGE_TITLES[pathname] || 'CentraSpace';
}

const CREATE_BUTTON_CLASS =
  'inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-accent-warm px-2.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover lg:min-h-0 lg:min-w-0 lg:px-4';

function CreateActionButton({ label, shortLabel, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={CREATE_BUTTON_CLASS}
      aria-label={label}
    >
      <span className="lg:hidden" aria-hidden="true">
        {shortLabel}
      </span>
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}

function TopUtilityBar({ title }) {
  const location = useLocation();
  const navigate = useNavigate();
  const projectIdMatch = location.pathname.match(/^\/projects\/(\d+)/);
  const projectId = projectIdMatch?.[1];
  const logout = useAuthStore((state) => state.logout);
  const user = useAuthStore((state) => state.user);
  const workspaces = useAuthStore((state) => state.workspaces);
  const activeWorkspaceId = useAuthStore((state) => state.activeWorkspaceId);
  const switchWorkspace = useAuthStore((state) => state.switchWorkspace);
  const refreshWorkspaces = useAuthStore((state) => state.refreshWorkspaces);
  const unreadCount = useNotificationsStore((state) => state.unreadCount);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);
  const [switchError, setSwitchError] = useState('');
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
      <CreateActionButton
        label="+ New Message"
        shortLabel="+"
        onClick={() => useMessagesStore.getState().openNewMessageModal()}
      />
    );
  } else if (isProjectsGrid && canManage) {
    createButton = (
      <CreateActionButton
        label="+ New Project"
        shortLabel="+"
        onClick={() => useProjectsStore.getState().openNewProjectModal()}
      />
    );
  } else if (isProjectDetail && canManage && projectId) {
    createButton = (
      <CreateActionButton
        label="+ New Task"
        shortLabel="+"
        onClick={() => useProjectsStore.getState().openNewTaskModal(Number(projectId))}
      />
    );
  } else if (
    location.pathname.startsWith('/calendar') &&
    canManageCalendarEvents(user?.role)
  ) {
    createButton = (
      <CreateActionButton
        label="+ New Event"
        shortLabel="+"
        onClick={() => useCalendarStore.getState().openNewEventModal()}
      />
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

  useEffect(() => {
    if (menuOpen) refreshWorkspaces();
  }, [menuOpen, refreshWorkspaces]);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
  }

  async function handleSwitchWorkspace(workspaceId) {
    if (workspaceId === activeWorkspaceId) {
      setMenuOpen(false);
      return;
    }
    setSwitchingId(workspaceId);
    setSwitchError('');
    try {
      await switchWorkspace(workspaceId);
    } catch (err) {
      setSwitchError(err.message || 'Failed to switch workspace');
      setSwitchingId(null);
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-stone-200/60 bg-card-base px-3 lg:gap-3 lg:px-6">
      <h1 className="min-w-0 truncate font-display text-base font-semibold text-ink-primary lg:text-lg">
        {pageTitle}
      </h1>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2 lg:gap-3">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex shrink-0 items-center gap-2 rounded-lg bg-warm-surface p-2 text-sm text-ink-muted transition-colors hover:text-ink-primary lg:px-3 lg:py-1.5"
          aria-label="Search"
        >
          <NavIcon name="search" className="h-4 w-4" />
          <span className="hidden lg:inline">Search...</span>
          <kbd className="hidden rounded border border-stone-200/60 bg-card-base px-1.5 py-0.5 text-xs lg:inline">
            ⌘K
          </kbd>
        </button>

        <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

        <ThemeToggleButton />

        <SocketStatusDot />

        <div className="relative shrink-0" ref={notifRef}>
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

        <div className="relative shrink-0" ref={menuRef}>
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
            <div className="absolute right-0 top-full z-50 mt-2 w-60 animate-fade-in rounded-lg border border-stone-200/60 bg-card-base py-1 shadow-dropdown">
              {workspaces.length > 0 && (
                <>
                  <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Workspaces
                  </p>
                  {workspaces.map((ws) => {
                    const isCurrent = ws.id === activeWorkspaceId;
                    const isSwitching = switchingId === ws.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        disabled={switchingId !== null}
                        onClick={() => handleSwitchWorkspace(ws.id)}
                        className={`flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-warm-surface disabled:cursor-not-allowed ${
                          isCurrent ? 'bg-accent-warm/5' : ''
                        }`}
                      >
                        <span className="min-w-0 truncate text-ink-primary">{ws.name}</span>
                        <span className="shrink-0 text-xs text-ink-muted">
                          {isSwitching ? 'Switching…' : isCurrent ? 'Current' : ws.role}
                        </span>
                      </button>
                    );
                  })}
                  <Link
                    to="/choose-workspace"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full px-4 py-2 text-left text-sm font-medium text-accent-warm transition-colors hover:bg-warm-surface"
                  >
                    + Create workspace
                  </Link>
                  {switchError && (
                    <p className="px-4 pb-1 text-xs text-semantic-error">{switchError}</p>
                  )}
                  <div className="my-1 border-t border-stone-200/60" />
                </>
              )}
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
