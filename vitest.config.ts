import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Setiap tes jalan dua kali: sekali sebagai Arcadia, sekali sebagai MDL.
const project = (branch: 'arcadia' | 'mdl') => ({
  plugins: [react()],
  define: { __BRANCH__: JSON.stringify(branch) },
  resolve: {
    alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/test/pwa-register.ts', import.meta.url)) },
  },
  test: {
    name: branch,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'supabase/tests/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    testTimeout: 15_000,
    hookTimeout: 60_000,
  },
})

export default defineConfig({
  // Setiap berkas membuka Postgres sendiri. Lebih dari ini, laptop malah lebih lambat.
  test: { projects: [project('arcadia'), project('mdl')], maxWorkers: 5 },
})
