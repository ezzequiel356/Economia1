import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// El frontend (5173) reenvia /api al backend (3000) evitando problemas de CORS.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
