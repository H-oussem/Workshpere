import useThemeStore from '../../store/themeStore';
import NavIcon from '../layout/NavIcon';

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'monitor' },
];

// Full three-way control, used on the Settings > Profile "Appearance" card.
export function ThemeSegmentedControl() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <div className="inline-flex rounded-lg border border-stone-200/60 bg-warm-surface p-1">
      {THEME_OPTIONS.map((option) => {
        const isActive = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-pressed={isActive}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-card-base text-ink-primary shadow-premium-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <NavIcon name={option.icon} className="h-4 w-4" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// Compact single-icon toggle for the top bar — flips between light and dark
// directly (leaving "system" mode) rather than cycling all three.
export function ThemeToggleButton({ className = '' }) {
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className={`rounded-lg p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary ${className}`}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <NavIcon name={isDark ? 'sun' : 'moon'} className="h-5 w-5" />
    </button>
  );
}
