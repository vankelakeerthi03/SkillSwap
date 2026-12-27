/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#050814',
          900: '#090d1f',
          850: '#0d132b',
          800: '#121a38',
          700: '#1b254b',
        },
        brand: {
          purple: '#6d28d9',
          violet: '#8b5cf6',
          orchid: '#a855f7',
          pink: '#ec4899',
          neon: '#ff3d9a',
          cyan: '#38bdf8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 32px -6px rgba(139, 92, 246, 0.45)',
        'glow-pink': '0 0 32px -6px rgba(236, 72, 153, 0.45)',
        glass: '0 18px 50px -15px rgba(5, 8, 20, 0.75)',
        card: '0 12px 30px -12px rgba(0, 0, 0, 0.55)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #6d28d9 0%, #9333ea 50%, #ec4899 100%)',
        'brand-soft': 'linear-gradient(135deg, rgba(109,40,217,0.18) 0%, rgba(236,72,153,0.12) 100%)',
      },
      animation: {
        'float-slow': 'floatSlow 7s ease-in-out infinite',
        'float-delayed': 'floatSlow 8.5s ease-in-out 1.5s infinite',
        'pulse-soft': 'pulseSoft 4s ease-in-out infinite',
        'gradient-shift': 'gradientShift 9s ease infinite',
        'shimmer': 'shimmer 1.8s linear infinite',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '0.9' },
        },
        gradientShift: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
}
