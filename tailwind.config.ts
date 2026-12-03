import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#07070b', 900: '#0b0b10', 800: '#12121a', 700: '#1b1b26', 600: '#262633' },
        hype: { 400: '#ff7a5c', 500: '#ff5a36', 600: '#e8431f' }
      },
      fontFamily: {
        display: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      },
      boxShadow: { glow: '0 20px 60px -20px rgba(255,90,54,0.45)' }
    }
  },
  plugins: []
} satisfies Config;
