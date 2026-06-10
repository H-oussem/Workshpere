import { formatPresenceLabel, OVERRIDE_STATUS_OPTIONS } from '../../utils/presenceDisplay';

function PresenceStatusPopover({
  user,
  setStatus,
  isUpdating = false,
  error = null,
  onSelect,
  className = '',
}) {
  const statusLabel = formatPresenceLabel(user?.status);
  const showSetAvailable = user?.status !== 'AVAILABLE';

  const handleSelectStatus = async (status) => {
    const ok = await setStatus(status);
    if (ok) onSelect?.();
  };

  return (
    <div
      className={`w-56 rounded-lg border border-stone-200/60 bg-card-base shadow-dropdown ${
        isUpdating ? 'pointer-events-none opacity-70' : ''
      } ${className}`.trim()}
      role="menu"
      aria-label="Availability status"
    >
      <div className="border-b border-stone-200/60 px-3 py-2.5">
        <p className="truncate text-sm font-medium text-ink-primary">{user?.name}</p>
        <p className="text-xs text-ink-muted">{statusLabel}</p>
      </div>

      <div className="py-1">
        {OVERRIDE_STATUS_OPTIONS.map((option) => {
          const isActive = user?.status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              onClick={() => handleSelectStatus(option.value)}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-warm-surface ${
                isActive ? 'font-medium text-ink-primary' : 'text-ink-muted'
              }`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${option.dotClass}`} />
              {option.label}
            </button>
          );
        })}
      </div>

      {showSetAvailable && (
        <div className="border-t border-stone-200/60 py-1">
          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelectStatus('AVAILABLE')}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-status-available" />
            Set as Available
          </button>
        </div>
      )}

      {error && (
        <p className="border-t border-stone-200/60 px-3 py-2 text-xs text-semantic-error">{error}</p>
      )}
    </div>
  );
}

export default PresenceStatusPopover;
