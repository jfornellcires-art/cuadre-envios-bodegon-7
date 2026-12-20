import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // En desarrollo, /api va al servidor local de Cloudflare (npm run api).
  server: { proxy: { '/api': 'http://localhost:8788' } },
})
