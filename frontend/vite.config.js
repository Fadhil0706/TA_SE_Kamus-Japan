import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Proyek ini dijalankan dari WSL dengan folder di /mnt/c.
    // File watching bawaan (inotify) tidak bekerja di drive Windows,
    // jadi pakai polling agar hot reload ikut mendeteksi perubahan.
    watch: {
      usePolling: true,
      interval: 300,
    },
  },
})
