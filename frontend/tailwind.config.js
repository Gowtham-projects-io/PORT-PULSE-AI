/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        xs: '375px',
      },
      colors: {
        arctic: {
          main: '#FFFFFF',
          page: '#F4F7FA',
          card: '#FFFFFF',
          secondary: '#E8EEF3',
          sidebar: '#F8FAFC',
          border: '#DCE5EC',
        },
        navyPrimary: '#183247',
        tealAccent: '#078F91',
        tealSecondary: '#39B9C6',
        textMuted: '#718397',
        statusSuccess: '#269B72',
        statusWarn: '#E5A441',
        statusError: '#D95F69',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      boxShadow: {
        softCard: '0 2px 10px rgba(24, 50, 71, 0.05), 0 1px 2px rgba(24, 50, 71, 0.04)',
        softHover: '0 8px 24px rgba(24, 50, 71, 0.08)',
        tealRing: '0 0 0 3px rgba(7, 143, 145, 0.14)',
      },
    },
  },
  plugins: [],
}
