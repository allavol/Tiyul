/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    fontFamily: {
      sans: ['Heebo', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      display: ['Heebo', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      body: ['Heebo', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      hebrew: ['Heebo', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
    },
    extend: {
      colors: {
        // Trail Blaze & Limestone palette linked to CSS variables (F14)
        brand: {
          deep: 'var(--bg-deep)',
          card: 'var(--bg-card)',
          surface: 'var(--bg-surface)',
          rail: 'var(--bg-rail)',
          border: 'var(--border-subtle)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          light: '#6BC79B',
          dim: 'var(--accent-dim)',
          secondary: 'var(--accent-secondary)',
          glow: 'var(--accent-glow)',
          muted: 'var(--border-accent)',
        },
      },
      animation: {
        'spin-slow': 'spin 4s linear infinite',
        'fade-in': 'fadeIn 0.25s ease-out forwards',
        'slide-up': 'slideUpFade 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
        slideUpFade: {
          from: { opacity: 0, transform: 'translateY(10px) scale(0.985)' },
          to: { opacity: 1, transform: 'translateY(0) scale(1)' },
        },
      },
      backdropBlur: {
        '3xl': '48px',
      },
    },
  },
  plugins: [],
}
