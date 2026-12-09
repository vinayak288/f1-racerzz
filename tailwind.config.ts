/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        apex: {
          bg: '#06080d',
          panel: '#0c1019',
          card: '#121826',
          border: '#1e293b',
          red: '#ff2a3c',
          orange: '#ff6b00',
          blue: '#00d2ff',
          gold: '#fbbf24',
        },
      },
      fontFamily: {
        display: ['"Orbitron"', '"Rajdhani"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
