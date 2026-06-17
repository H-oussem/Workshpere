/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'warm-canvas': '#FAFAF9',
        'warm-surface': '#F5F5F4',
        surface: '#F5F5F4',
        'card-base': '#FFFFFF',
        'ink-primary': '#1C1917',
        'ink-muted': '#78716C',
        'accent-warm': '#B4532C',
        'accent-hover': '#9A4222',
        semantic: {
          error: '#EF4444',
          success: '#10B981',
          warning: '#D97706',
        },
        status: {
          available: '#10B981',
          busy: '#F59E0B',
          meeting: '#EF4444',
          remote: '#3B82F6',
          offline: '#9CA3AF',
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
