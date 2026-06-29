/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        soccer: {
          dark: 'var(--bg-color)',
          card: 'var(--card-bg)',
          border: 'var(--border-color)',
          muted: 'var(--text-muted)',
          accent: '#10B981', // emerald
          gold: '#F59E0B',   // amber
          live: '#EF4444',   // red
          field: '#064E3B',  // dark green
        }
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'sans-serif'],
      },
      animation: {
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      }
    },
  },
  plugins: [],
}
