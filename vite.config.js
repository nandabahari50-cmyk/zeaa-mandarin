import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api/* diteruskan ke backend lokal (ubah port sesuai backend lu)
export default defineConfig({
  plugins: [react()],
  server: { host: true, proxy: { '/api': 'http://localhost:3001' } },
})
