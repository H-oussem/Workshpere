import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useAuthStore from '../../store/authStore';
import { useClickOutside } from '../../hooks/useClickOutside';
import { usePresenceStatus } from '../../hooks/usePresenceStatus';
import PresenceStatusPopover from '../shared/PresenceStatusPopover';
import { formatPresenceLabel, PRESENCE_STATUS_COLORS } from '../../utils/presenceDisplay';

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

function UserPresenceMenu({ expanded }) {
  const user = useAuthStore((state) => state.user);
  const { setStatus, isUpdating, error } = usePresenceStatus();
  const [open, setOpen] = useState(false);
  const [portalPos, setPortalPos] = useState(null);
  const containerRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);

  const initials = getInitials(user?.name);
  const displayRole = formatRole(user?.role);
  const statusLabel = formatPresenceLabel(user?.status);
  const statusColor = PRESENCE_STATUS_COLORS[user?.status] || PRESENCE_STATUS_COLORS.OFFLINE;

  const handleClose = useCallback(() => setOpen(false), []);
  useClickOutside([containerRef, popoverRef], handleClose, open);

  useEffect(() => {
    if (!open || expanded || !triggerRef.current) {
      setPortalPos(null);
      return undefined;
    }

    function updatePosition() {
      const rect = triggerRef.current.getBoundingClientRect();
      setPortalPos({ top: rect.top, left: rect.right + 8 });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, expanded]);

  const popoverPanel = (
    <div ref={popoverRef} className="z-50">
      <PresenceStatusPopover
        user={user}
        setStatus={setStatus}
        isUpdating={isUpdating}
        error={error}
        onSelect={handleClose}
      />
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={isUpdating}
        className={`mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-warm-surface/50 disabled:pointer-events-none disabled:opacity-70 ${
          expanded ? '' : 'justify-center px-0'
        }`}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Change availability status"
      >
        <div className="relative shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold text-ink-primary">
            {initials}
          </div>
          <span
            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
          />
        </div>
        {expanded && (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-primary">{user?.name || 'User'}</p>
            <p className="truncate text-xs text-ink-muted">
              {displayRole} · {statusLabel}
            </p>
          </div>
        )}
      </button>

      {open &&
        (expanded ? (
          <div className="absolute bottom-full left-0 z-50 mb-2">{popoverPanel}</div>
        ) : (
          portalPos &&
          createPortal(
            <div className="fixed z-50" style={{ top: portalPos.top, left: portalPos.left }}>
              {popoverPanel}
            </div>,
            document.body
          )
        ))}
    </div>
  );
}

export default UserPresenceMenu;
