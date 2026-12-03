import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // House lights: a deep teal-charcoal rather than neutral black, so the
        // amber accent reads as projector light instead of a warning colour.
        ink: { 950: '#080e0f', 900: '#0c1415', 800: '#122020', 700: '#1a2b2a', 600: '#263a38' },
        lamp: { 300: '#f8d79b', 400: '#f0bc69', 500: '#e2a03f', 600: '#be7c25', 700: '#8f5c17' },
        paper: '#f4f1e8',
        // Every step clears 4.5:1 on the ink ground so captions stay readable at 12px.
        mist: { 400: '#b3bfbb', 500: '#93a39f', 600: '#7d8f8b' },
        // Semantic only, never used as a second accent.
        ok: '#7fb69a',
        danger: '#ef8b72'
      },
      fontFamily: {
        sans: ['Archivo', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Instrument Serif', 'Georgia', 'ui-serif', 'serif']
      },
      borderRadius: {
        // One stated scale: actions are pills, panels 12, prints 2.
        print: '2px',
        panel: '12px'
      },
      boxShadow: {
        lift: '0 28px 60px -32px rgba(0, 0, 0, 0.95)'
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        glow: {
          from: { opacity: '0' },
          to: { opacity: '1' }
        }
      },
      animation: {
        rise: 'rise 720ms cubic-bezier(0.16, 0.84, 0.44, 1) both',
        glow: 'glow 900ms ease-out both'
      }
    }
  },
  plugins: []
} satisfies Config;
