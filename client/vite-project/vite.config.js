import { realpathSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const root = realpathSync(dirname(fileURLToPath(import.meta.url)))
if (process.cwd().toLowerCase() !== root.toLowerCase()) {
  process.chdir(root)
}

export default defineConfig({
  root,
  plugins: [react()],
  server: {
    host: 'localhost',
    port: 5173
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/recharts/')) return 'charts'
          if (id.includes('/node_modules/d3-')) return 'd3'
          if (id.includes('/node_modules/framer-motion/')) return 'motion'
          if (id.includes('/node_modules/lucide-react/')) return 'icons'
        }
      }
    }
  }
})
