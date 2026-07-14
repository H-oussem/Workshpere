import { useEffect, useRef, useState } from 'react';
import { formatRoleLabel, ROLE_BADGE_CLASS } from '../../utils/memberDisplay';
import ConfirmDialog from '../shared/ConfirmDialog';

const ROLE_OPTIONS = [
  {
    value: 'ADMIN',
    label: 'Admin',
    description: 'Full workspace control, members & settings',
  },
  {
    value: 'MANAGER',
    label: 'Manager',
    description: 'Projects, calendar events & announcements',
  },
  {
    value: 'EMPLOYEE',
    label: 'Employee',
    description: 'Standard access to workspace tools',
  },
];

function MemberRoleSelect({ user, currentUserId, onRoleChange, disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [pendingRole, setPendingRole] = useState(null);
  const containerRef = useRef(null);

  const isSelf = Number(currentUserId) === Number(user.id);
  const isDisabled = disabled || isUpdating || isSelf;
  const badgeClass = ROLE_BADGE_CLASS[user.role] || ROLE_BADGE_CLASS.EMPLOYEE;

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }

    function handleEscape(e) {
      if (e.key === 'Escape') setIsOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  async function applyRoleChange(nextRole) {
    setIsUpdating(true);
    try {
      await onRoleChange(user.id, nextRole);
    } catch {
      // Parent surfaces error; keep current role displayed
    } finally {
      setIsUpdating(false);
    }
  }

  function handleSelect(nextRole) {
    setIsOpen(false);
    if (nextRole === user.role || isDisabled) return;

    if (nextRole === 'ADMIN') {
      setPendingRole(nextRole);
      return;
    }

    applyRoleChange(nextRole);
  }

  async function handleConfirmRoleChange() {
    if (!pendingRole) return;
    await applyRoleChange(pendingRole);
    setPendingRole(null);
  }

  if (isDisabled && !isSelf) {
    return (
      <span
        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
      >
        {formatRoleLabel(user.role)}
      </span>
    );
  }

  if (isSelf) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
        title="Change your role in profile settings"
      >
        {formatRoleLabel(user.role)}
        <span className="font-normal text-ink-muted">(you)</span>
      </span>
    );
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => setIsOpen((open) => !open)}
        className={`inline-flex items-center gap-1.5 rounded-full border border-stone-200/60 bg-card-base px-2.5 py-1 text-xs font-semibold shadow-premium-sm transition-colors hover:border-accent-warm/40 hover:bg-warm-surface disabled:cursor-not-allowed disabled:opacity-60 ${badgeClass}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Change role for ${user.name}`}
      >
        <span>{formatRoleLabel(user.role)}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className={`shrink-0 opacity-60 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {isOpen && (
        <div
          className="absolute left-0 top-full z-20 mt-1.5 min-w-[220px] overflow-hidden rounded-xl border border-stone-200/60 bg-card-base py-1 shadow-premium-lg"
          role="listbox"
          aria-label="Role options"
        >
          {ROLE_OPTIONS.map((option) => {
            const isActive = option.value === user.role;
            const optionBadge = ROLE_BADGE_CLASS[option.value];

            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => handleSelect(option.value)}
                className={`flex w-full flex-col items-start gap-0.5 px-3 py-2.5 text-left transition-colors hover:bg-warm-surface ${
                  isActive ? 'bg-accent-warm/5' : ''
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${optionBadge}`}
                  >
                    {option.label}
                  </span>
                  {isActive && (
                    <span className="text-[10px] font-medium text-accent-warm">Current</span>
                  )}
                </span>
                <span className="text-xs text-ink-muted">{option.description}</span>
              </button>
            );
          })}
        </div>
      )}

      {isUpdating && (
        <span className="sr-only" aria-live="polite">
          Updating role…
        </span>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingRole)}
        title="Grant admin access?"
        message={`Grant admin access to ${user.name}? They will be able to manage members and workspace settings.`}
        confirmLabel="Grant admin"
        cancelLabel="Cancel"
        isLoading={isUpdating}
        loadingLabel="Updating…"
        onConfirm={handleConfirmRoleChange}
        onCancel={() => !isUpdating && setPendingRole(null)}
      />
    </div>
  );
}

export default MemberRoleSelect;
