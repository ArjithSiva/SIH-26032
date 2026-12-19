/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Option A — Earthy Modern Civic-Agri (locked in Phase 2 Design Gate)
        paper: '#FAF8F3',
        surface: {
          DEFAULT: '#FFFFFF',
          alt: '#F2EDE2',
        },
        ink: '#1C1917',
        muted: '#57534E',
        primary: {
          DEFAULT: '#14532D',
          dark: '#0F3F22',
          light: '#E6F0E8',
        },
        accent: {
          DEFAULT: '#B45309',
          bright: '#D97706',
          dark: '#92400E',
          light: '#FEF3C7',
        },
        border: {
          DEFAULT: '#DDD5C7',
          strong: '#C2B7A3',
        },
        danger: {
          DEFAULT: '#991B1B',
          light: '#FEE2E2',
        },
        success: {
          DEFAULT: '#166534',
          light: '#DCFCE7',
        },
      },
      fontFamily: {
        // DBIM typography standard: Noto Sans + Indic script families.
        sans: [
          '"Noto Sans"',
          '"Noto Sans Tamil"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"IBM Plex Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px',
        lg: '16px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(28, 25, 23, 0.06), 0 1px 2px rgba(28, 25, 23, 0.04)',
        'card-hover': '0 10px 24px -6px rgba(20, 83, 45, 0.14), 0 4px 8px -4px rgba(28, 25, 23, 0.07)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-6px)' },
          '40%': { transform: 'translateX(6px)' },
          '60%': { transform: 'translateX(-4px)' },
          '80%': { transform: 'translateX(4px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.35s ease-out both',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        'pop-in': 'popIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both',
        shake: 'shake 0.4s ease-in-out both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
