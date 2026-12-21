/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./privacy.html",
    "./terms.html",
    "./404.html",
    "./work/**/*.{html,js}",
    "./experience/**/*.{html,js}",
    "./achievements/**/*.{html,js}",
    "./about/**/*.{html,js}",
    "./contact/**/*.{html,js}",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./scripts/**/*.{js,ts}"
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ['"Manrope"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        background: '#FBFBFA',
        surface: '#F4F4F2',
        'surface-subtle': '#EFEFED',
        'surface-dark': '#080808',
        primary: '#0A0A0A',
        secondary: '#4A4A4F',
        muted: '#6E6E74',
        border: 'rgba(10, 10, 10, 0.11)',
        'border-dark': 'rgba(242, 242, 242, 0.11)',
      },
      borderRadius: {
        DEFAULT: '0px',
        none: '0px',
        sm: '0px',
        md: '0px',
        lg: '0px',
        xl: '0px',
        '2xl': '0px',
      }
    },
  },
  plugins: [],
}
