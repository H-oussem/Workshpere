const VARIANTS = {
  neutral:
    'bg-warm-surface border-stone-200/60 text-ink-primary hover:bg-warm-canvas',
  danger: 'bg-semantic-error border-semantic-error text-white hover:opacity-90',
  active:
    'bg-semantic-warning/10 border-semantic-warning/40 text-semantic-warning',
};

function CallControlButton({
  label,
  icon,
  onClick,
  variant = 'neutral',
  size = 'md',
  disabled = false,
  ariaLabel,
}) {
  const sizeClass = size === 'lg' ? 'h-16 w-16' : 'h-14 w-14';

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel || label}
        className={`flex ${sizeClass} items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.neutral}`}
      >
        {icon}
      </button>
      <span className="text-xs text-ink-muted">{label}</span>
    </div>
  );
}

export default CallControlButton;
