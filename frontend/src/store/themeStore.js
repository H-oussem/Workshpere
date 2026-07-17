import { create } from 'zustand';

const STORAGE_KEY = 'worksphere-theme';
const VALID_THEMES = ['light', 'dark', 'system'];

function getSystemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveTheme(theme) {
  return theme === 'system' ? (getSystemPrefersDark() ? 'dark' : 'light') : theme;
}

function applyResolvedTheme(resolved) {
  document.documentElement.classList.toggle('dark', resolved === 'dark');
}

function getStoredTheme() {
  const stored = localStorage.getItem(STORAGE_KEY);
  return VALID_THEMES.includes(stored) ? stored : 'system';
}

const initialTheme = getStoredTheme();
const initialResolved = resolveTheme(initialTheme);
applyResolvedTheme(initialResolved);

const useThemeStore = create((set) => ({
  theme: initialTheme,
  resolvedTheme: initialResolved,

  setTheme: (theme) => {
    if (!VALID_THEMES.includes(theme)) return;
    localStorage.setItem(STORAGE_KEY, theme);
    const resolved = resolveTheme(theme);
    applyResolvedTheme(resolved);
    set({ theme, resolvedTheme: resolved });
  },
}));

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (useThemeStore.getState().theme !== 'system') return;
  const resolved = resolveTheme('system');
  applyResolvedTheme(resolved);
  useThemeStore.setState({ resolvedTheme: resolved });
});

export default useThemeStore;
