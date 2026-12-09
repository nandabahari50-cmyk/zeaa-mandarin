import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api/* diteruskan ke backend lokal (ubah port sesuai backend lu)
export default defineConfig({
  plugins: [react()],
  // cap versi di layar: buat mastiin HP yang dibuka bukan JS lama dari cache
  define: {
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  server: { host: true, proxy: { '/api': 'http://localhost:3001' } },
})
