import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useCallsStore from '../../store/callsStore';
import useSocketStore from '../../store/socketStore';
import { useClickOutside } from '../../hooks/useClickOutside';
import { formatPresenceLabel, PRESENCE_STATUS_COLORS } from '../../utils/presenceDisplay';
import AvatarWithPresence from '../shared/AvatarWithPresence';

function formatRole(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function RolePill({ role }) {
  const isAdmin = role === 'ADMIN';
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        isAdmin
          ? 'bg-accent-warm/10 text-accent-warm ring-1 ring-inset ring-accent-warm/20'
          : 'bg-warm-surface text-ink-muted'
      }`}
    >
      {formatRole(role)}
    </span>
  );
}

function PresenceLabel({ status }) {
  const dotColor = PRESENCE_STATUS_COLORS[status] || PRESENCE_STATUS_COLORS.OFFLINE;
  const isOffline = !status || status === 'OFFLINE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${
        isOffline ? 'text-ink-muted' : 'text-ink-primary'
      }`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
      {formatPresenceLabel(status)}
    </span>
  );
}

function PhoneIcon({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function MessageIcon({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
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

  function handleMessageClick(e) {
    e.stopPropagation();
    closeInfo();
    navigate(`/messages?dmUserId=${user.id}`);
  }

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
      className="absolute right-3 top-10 z-20 w-56 animate-scale-in rounded-lg border border-stone-200/60 bg-card-base p-3 shadow-dropdown"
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
      <p className="break-all text-xs font-medium text-ink-primary">{user.email}</p>
      <p className="mt-2 text-xs text-ink-muted">{user.bio || 'No bio provided.'}</p>
    </div>
  );

  const avatar = <AvatarWithPresence user={user} size="md" />;

  const actionButtonClass =
    'flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent-warm/40 hover:bg-warm-surface disabled:cursor-not-allowed disabled:opacity-50';

  const cardActions = !isCurrentUser && (
    <div className="mt-3 flex items-center gap-2">
      <button type="button" onClick={handleMessageClick} className={actionButtonClass}>
        <MessageIcon className="h-3.5 w-3.5" />
        Message
      </button>
      <button
        type="button"
        onClick={handleCallClick}
        disabled={isCallActive() || !isSocketConnected}
        title={isSocketConnected ? 'Voice call' : disconnectedTitle}
        aria-label={isSocketConnected ? `Call ${user.name}` : disconnectedTitle}
        className={actionButtonClass}
      >
        <PhoneIcon className="h-3.5 w-3.5" />
        Call
      </button>
    </div>
  );

  if (viewMode === 'list') {
    return (
      <article
        onClick={handleCardClick}
        className="group relative flex cursor-pointer items-center gap-4 rounded-xl border border-stone-200/60 bg-card-base p-4 transition-all duration-200 hover:border-accent-warm/30 hover:shadow-card-hover"
      >
        {infoButton}
        {infoPopover}
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink-primary">{user.name}</h3>
            {youBadge}
            <RolePill role={user.role} />
            {user.department && (
              <span className="text-xs text-ink-muted">· {user.department}</span>
            )}
          </div>
          <div className="mt-1">
            <PresenceLabel status={user.status} />
          </div>
        </div>
        {!isCurrentUser && (
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={handleMessageClick}
              aria-label={`Message ${user.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200/60 text-ink-muted transition-colors hover:border-accent-warm/40 hover:bg-warm-surface hover:text-ink-primary"
            >
              <MessageIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleCallClick}
              disabled={isCallActive() || !isSocketConnected}
              title={isSocketConnected ? 'Voice call' : disconnectedTitle}
              aria-label={isSocketConnected ? `Call ${user.name}` : disconnectedTitle}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200/60 text-ink-muted transition-colors hover:border-accent-warm/40 hover:bg-warm-surface hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PhoneIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      onClick={handleCardClick}
      className="group relative flex cursor-pointer flex-col rounded-xl border border-stone-200/60 bg-card-base p-4 transition-all duration-200 hover:border-accent-warm/30 hover:shadow-card-hover"
    >
      {infoButton}
      {infoPopover}
      <div className="mb-3">{avatar}</div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-ink-primary">{user.name}</h3>
        {youBadge}
      </div>
      <div className="mt-1.5">
        <PresenceLabel status={user.status} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <RolePill role={user.role} />
        {user.department && (
          <span className="text-xs text-ink-muted">{user.department}</span>
        )}
      </div>
      {user.bio && (
        <p className="mt-2 line-clamp-2 text-xs text-ink-muted">{user.bio}</p>
      )}
      {cardActions}
    </article>
  );
}

export default EmployeeCard;
