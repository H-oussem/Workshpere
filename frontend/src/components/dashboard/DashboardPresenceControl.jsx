import { useCallback, useRef, useState } from 'react';
import useAuthStore from '../../store/authStore';
import { useClickOutside } from '../../hooks/useClickOutside';
import { usePresenceStatus } from '../../hooks/usePresenceStatus';
import PresenceStatusPopover from '../shared/PresenceStatusPopover';
import { formatPresenceLabel, PRESENCE_STATUS_COLORS } from '../../utils/presenceDisplay';

function ChevronDownIcon() {
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0 text-ink-muted"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function DashboardPresenceControl() {
  const user = useAuthStore((state) => state.user);
  const { setStatus, isUpdating, error } = usePresenceStatus();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const popoverRef = useRef(null);

  const statusLabel = formatPresenceLabel(user?.status);
  const statusColor = PRESENCE_STATUS_COLORS[user?.status] || PRESENCE_STATUS_COLORS.OFFLINE;

  const handleClose = useCallback(() => setOpen(false), []);
  useClickOutside([containerRef, popoverRef], handleClose, open);

  return (
    <span ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={isUpdating}
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/60 bg-warm-surface/50 px-2.5 py-1 text-sm font-normal text-ink-muted transition-colors hover:bg-warm-surface disabled:pointer-events-none disabled:opacity-70"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Change availability status"
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${statusColor}`} aria-hidden="true" />
        {statusLabel}
        <ChevronDownIcon />
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="absolute right-0 top-full z-50 mt-2 sm:left-0 sm:right-auto"
        >
          <PresenceStatusPopover
            user={user}
            setStatus={setStatus}
            isUpdating={isUpdating}
            error={error}
            onSelect={handleClose}
          />
        </div>
      )}
    </span>
  );
}

export default DashboardPresenceControl;
