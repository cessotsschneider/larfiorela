import { type Config } from 'tailwindcss'

export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#D4AF37', // dourado/amarelo da logo
        secondary: '#1E3A8A', // azul escuro da logo
        accent: '#818CF8', // azul claro dos elementos decorativos
        white: '#FFFFFF',
      },
    },
  },
  plugins: [],
} satisfies Config