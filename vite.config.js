import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('react-router-dom') || id.includes('/react/')) {
              return 'react-vendor'
            }
            if (id.includes('@supabase/')) {
              return 'supabase-vendor'
            }
            if (id.includes('recharts') || id.includes('d3-')) {
              return 'charts-vendor'
            }
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'pdf-vendor'
            }
            if (id.includes('xlsx')) {
              return 'xlsx-vendor'
            }
          }
        },
      },
    },
  },
})
