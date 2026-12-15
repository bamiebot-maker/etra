/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        surface: {
          950: '#06080d',
          900: '#0b0f17',
          850: '#101622',
          800: '#161e2e',
        },
        fiber: {
          400: '#34f5b5',
          500: '#10d998',
          600: '#05b37c',
        },
      },
      boxShadow: {
        glow: '0 0 40px -10px rgba(16, 217, 152, 0.35)',
        card: '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 12px 32px -12px rgba(0,0,0,0.65)',
      },
    },
  },
  plugins: [],
};
