/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#292B28',
        surface: '#FFFFFF',
        elevated: '#E8DCC5',
        gold: '#B96B45',
        champagne: '#E8DCC5',
        emerald: '#173F35',
        ruby: '#B7312C',
        amber: '#E6B422',
        ivory: '#FAF7F0',
        muted: '#5C615B'
      },
      fontFamily: {
        display: ['Cormorant Garamond', 'serif'],
        sans: ['Poppins', 'sans-serif']
      },
      boxShadow: {
        glow: '0 0 32px rgba(201, 162, 77, .12)'
      },
      borderRadius: { '4xl': '2rem' }
    }
  },
  plugins: []
}
