import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The app serves the build from trike://app/, so asset URLs stay relative.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: '../Sources/Trike/Resources/Web',
    emptyOutDir: true,
  },
  server: { port: 5173, strictPort: true },
})
