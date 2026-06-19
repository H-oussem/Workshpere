import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useCallsStore from '../../store/callsStore';
import useSocketStore from '../../store/socketStore';
import { useClickOutside } from '../../hooks/useClickOutside';
import AvatarWithPresence from '../shared/AvatarWithPresence';

function formatRole(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function EmployeeCard({ user, viewMode = 'grid' }) {
  const [showInfo, setShowInfo] = useState(false);
  const navigate = useNavigate();
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const currentUserId = useAuthStore((state) => state.user?.id);
  const initiateCall = useCallsStore((s) => s.initiateCall);
  const isCallActive = useCallsStore((s) => s.isCallActive);
  const socketStatus = useSocketStore((s) => s.status);
  const isSocketConnected = socketStatus === 'connected';
  const disconnectedTitle = 'Realtime disconnected — calls unavailable';
  const isCurrentUser =
    currentUserId != null && Number(user.id) === Number(currentUserId);

  const closeInfo = useCallback(() => setShowInfo(false), []);

  useClickOutside([popoverRef, triggerRef], closeInfo, showInfo);

  useEffect(() => {
    if (!showInfo) return undefined;

    function handleEscape(event) {
      if (event.key === 'Escape') closeInfo();
    }

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showInfo, closeInfo]);

  function handleCallClick(e) {
    e.stopPropagation();
    if (isCallActive() || !isSocketConnected) return;
    initiateCall(user.id, user.name);
    closeInfo();
  }

  const handleCardClick = () => {
    closeInfo();
    if (isCurrentUser) {
      navigate('/settings/profile');
    } else {
      navigate(`/messages?dmUserId=${user.id}`);
    }
  };

  const youBadge = isCurrentUser && (
    <span className="rounded-full bg-accent-warm/10 px-2 py-0.5 text-xs font-medium text-accent-warm">
      You
    </span>
  );

  const infoButton = (
    <button
      ref={triggerRef}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setShowInfo((prev) => !prev);
      }}
      className="absolute right-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-full text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
      aria-label="View employee details"
      aria-expanded={showInfo}
    >
      ⓘ
    </button>
  );

  const infoPopover = showInfo && (
    <div
      ref={popoverRef}
      className="absolute right-3 top-10 z-20 w-56 rounded-lg border border-stone-200/60 bg-card-base p-3 shadow-dropdown"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Employee details"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-ink-primary">{user.name}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            closeInfo();
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
          aria-label="Close"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>
      <p className="text-xs font-medium text-ink-primary">{user.email}</p>
      <p className="mt-2 text-xs text-ink-muted">{user.bio || 'No bio provided.'}</p>
      {!isCurrentUser && (
        <button
          type="button"
          onClick={handleCallClick}
          disabled={isCallActive() || !isSocketConnected}
          title={isSocketConnected ? 'Voice call' : disconnectedTitle}
          aria-label={isSocketConnected ? `Call ${user.name}` : disconnectedTitle}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-stone-200/60 px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-warm-surface disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          >
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
          Call
        </button>
      )}
    </div>
  );

  const avatar = <AvatarWithPresence user={user} size="md" />;

  if (viewMode === 'list') {
    return (
      <article
        onClick={handleCardClick}
        className="relative flex cursor-pointer items-center gap-4 rounded-xl border border-stone-200/60 bg-card-base p-4 transition-all duration-200 hover:scale-[1.01] hover:shadow-card-hover"
      >
        {infoButton}
        {infoPopover}
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink-primary">{user.name}</h3>
            {youBadge}
            <span className="rounded-full bg-warm-surface px-2 py-0.5 text-xs text-ink-muted">
              {formatRole(user.role)}
            </span>
          </div>
          {user.department && (
            <p className="mt-0.5 text-xs text-ink-muted">{user.department}</p>
          )}
          {user.bio && (
            <p className="mt-1 line-clamp-1 text-xs text-ink-muted">{user.bio}</p>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={handleCardClick}
      className="relative cursor-pointer rounded-xl border border-stone-200/60 bg-card-base p-4 transition-all duration-200 hover:scale-[1.01] hover:shadow-card-hover"
    >
      {infoButton}
      {infoPopover}
      <div className="mb-3">{avatar}</div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-ink-primary">{user.name}</h3>
        {youBadge}
      </div>
      <span className="mt-1 inline-block rounded-full bg-warm-surface px-2 py-0.5 text-xs text-ink-muted">
        {formatRole(user.role)}
      </span>
      {user.department && (
        <p className="mt-2 text-xs text-ink-muted">{user.department}</p>
      )}
      {user.bio && (
        <p className="mt-2 line-clamp-2 text-xs text-ink-muted">{user.bio}</p>
      )}
    </article>
  );
}

export default EmployeeCard;
