import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // EduChimera brand palette
        navy: {
          950: '#060C18',
          900: '#0B1120',
          800: '#111827',
          700: '#1a2235',
        },
        indigo: {
          DEFAULT: '#6366F1',
          50: '#eef2ff',
          100: '#e0e7ff',
          400: '#818cf8',
          500: '#6366F1',
          600: '#4f46e5',
          700: '#4338ca',
        },
        violet: {
          DEFAULT: '#8B5CF6',
          500: '#8B5CF6',
          600: '#7c3aed',
        },
        teal: {
          DEFAULT: '#14B8A6',
          400: '#2dd4bf',
          500: '#14B8A6',
          600: '#0d9488',
        },
        surface: '#F8FAFC',
      },
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0,0,0,0.3), 0 1px 2px -1px rgba(0,0,0,0.3)',
        'card-lg': '0 4px 6px -1px rgba(0,0,0,0.4), 0 2px 4px -2px rgba(0,0,0,0.4)',
      },
    },
  },
  plugins: [],
}

export default config
