import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import AvatarWithPresence from '../shared/AvatarWithPresence';

function formatRole(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function EmployeeCard({ user, viewMode = 'grid' }) {
  const [showInfo, setShowInfo] = useState(false);
  const navigate = useNavigate();
  const currentUserId = useAuthStore((state) => state.user?.id);
  const isCurrentUser =
    currentUserId != null && Number(user.id) === Number(currentUserId);

  const handleCardClick = () => {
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
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setShowInfo((prev) => !prev);
      }}
      className="absolute right-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-full text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
      aria-label="View employee details"
    >
      ⓘ
    </button>
  );

  const infoPopover = showInfo && (
    <div
      className="absolute right-3 top-10 z-20 w-56 rounded-lg border border-stone-200/60 bg-card-base p-3 shadow-dropdown"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Employee details"
    >
      <p className="text-xs font-medium text-ink-primary">{user.email}</p>
      <p className="mt-2 text-xs text-ink-muted">{user.bio || 'No bio provided.'}</p>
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
