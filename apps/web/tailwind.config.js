/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#09090b',
        surface: '#121214',
        surfaceBorder: '#27272a',
        accent: '#D4FF00', // Bulletproof style electric lime
        accentHover: '#BCE000',
        danger: '#FF3366',
        success: '#00E599',
      },
      fontFamily: {
        headline: ['Syne', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
        sans: ['Space Grotesk', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
