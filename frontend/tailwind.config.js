/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'warm-canvas': 'rgb(var(--color-warm-canvas) / <alpha-value>)',
        'warm-surface': 'rgb(var(--color-warm-surface) / <alpha-value>)',
        surface: 'rgb(var(--color-warm-surface) / <alpha-value>)',
        'card-base': 'rgb(var(--color-card-base) / <alpha-value>)',
        'ink-primary': 'rgb(var(--color-ink-primary) / <alpha-value>)',
        'ink-muted': 'rgb(var(--color-ink-muted) / <alpha-value>)',
        'accent-warm': 'rgb(var(--color-accent-warm) / <alpha-value>)',
        'accent-hover': 'rgb(var(--color-accent-hover) / <alpha-value>)',
        semantic: {
          error: 'rgb(var(--color-semantic-error) / <alpha-value>)',
          success: 'rgb(var(--color-semantic-success) / <alpha-value>)',
          warning: 'rgb(var(--color-semantic-warning) / <alpha-value>)',
        },
        status: {
          available: 'rgb(var(--color-status-available) / <alpha-value>)',
          busy: 'rgb(var(--color-status-busy) / <alpha-value>)',
          meeting: 'rgb(var(--color-status-meeting) / <alpha-value>)',
          remote: 'rgb(var(--color-status-remote) / <alpha-value>)',
          offline: 'rgb(var(--color-status-offline) / <alpha-value>)',
        },
        // Only the light "chrome" shades (borders, skeletons, muted dots) are
        // overridden so they flip with the theme. 700+ (e.g. the stone-900
        // modal backdrops) deliberately stay the stock Tailwind palette,
        // since those are meant to stay dark in both themes.
        stone: {
          50: 'rgb(var(--color-stone-50) / <alpha-value>)',
          100: 'rgb(var(--color-stone-100) / <alpha-value>)',
          200: 'rgb(var(--color-stone-200) / <alpha-value>)',
          300: 'rgb(var(--color-stone-300) / <alpha-value>)',
          400: 'rgb(var(--color-stone-400) / <alpha-value>)',
          500: 'rgb(var(--color-stone-500) / <alpha-value>)',
          600: 'rgb(var(--color-stone-600) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        'premium-sm':
          '0 1px 2px 0 rgba(28, 25, 23, 0.05), 0 1px 3px 0 rgba(28, 25, 23, 0.06)',
        'premium-md':
          '0 4px 6px -1px rgba(28, 25, 23, 0.08), 0 2px 4px -2px rgba(28, 25, 23, 0.06)',
        'premium-lg':
          '0 10px 15px -3px rgba(28, 25, 23, 0.1), 0 4px 6px -4px rgba(28, 25, 23, 0.08)',
        card: '0 1px 3px 0 rgba(28, 25, 23, 0.06), 0 1px 2px -1px rgba(28, 25, 23, 0.06)',
        'card-hover':
          '0 4px 6px -1px rgba(28, 25, 23, 0.08), 0 2px 4px -2px rgba(28, 25, 23, 0.06)',
        modal:
          '0 20px 25px -5px rgba(28, 25, 23, 0.1), 0 8px 10px -6px rgba(28, 25, 23, 0.08)',
        dropdown:
          '0 10px 15px -3px rgba(28, 25, 23, 0.08), 0 4px 6px -4px rgba(28, 25, 23, 0.06)',
        inset: 'inset 0 2px 4px 0 rgba(28, 25, 23, 0.04)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-down': {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'call-pulse': {
          '0%': { transform: 'scale(1)', opacity: '0.4' },
          '100%': { transform: 'scale(1.5)', opacity: '0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out',
        'slide-up': 'slide-up 0.25s ease-out',
        'slide-down': 'slide-down 0.25s ease-out',
        'scale-in': 'scale-in 0.2s ease-out',
        shimmer: 'shimmer 1.5s infinite linear',
        'call-pulse': 'call-pulse 1.5s ease-out infinite',
      },
    },
  },
  plugins: [],
}
