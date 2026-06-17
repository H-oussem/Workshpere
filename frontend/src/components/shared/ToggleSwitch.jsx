function ToggleSwitch({ isActive, onToggle, disabled = false, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-accent-warm/40 disabled:cursor-not-allowed disabled:opacity-60 ${
        isActive
          ? 'border-accent-warm bg-accent-warm'
          : 'border-stone-200/60 bg-warm-surface'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          isActive ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default ToggleSwitch;
