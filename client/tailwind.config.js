/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#F2F6F3',
          100: '#E2ECE5',
          200: '#C5D8CB',
          600: '#2A5B42',
          700: '#214A35',
          800: '#1B3B2B',
          900: '#12291E',
        },
        millet: {
          50: '#FBF8F1',
          100: '#F7F3EA',
          200: '#EDE5D3',
          300: '#DFD2B5',
          400: '#C8B085',
        },
        turmeric: {
          50: '#FDF6EC',
          100: '#F9E8CE',
          400: '#DF9B46',
          500: '#C87D32',
          600: '#A96422',
        },
        terracotta: {
          500: '#B85C38',
          600: '#9A4829',
        },
      },
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(27, 59, 43, 0.06), 0 2px 6px -1px rgba(27, 59, 43, 0.04)',
        elevated: '0 16px 40px -10px rgba(27, 59, 43, 0.14)',
      },
    },
  },
  plugins: [],
};
