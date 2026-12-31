import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { BRANCHES, isBranchId, type BranchConfig } from './src/config/branch.ts'
import { publicKeyProblem } from './src/config/public-key.ts'
import { dockerDatabase, type DockerKeys } from './supabase/local/docker-plugin.ts'
import { localDatabase } from './supabase/local/vite-plugin.ts'

function branchHtml(branch: BranchConfig): Plugin {
  return {
    name: 'bkr-branch-html',
    transformIndexHtml: (html) =>
      html
        .replaceAll('%BRANCH_THEME%', branch.themeColor)
        .replaceAll('%BRANCH_TITLE%', branch.appTitle)
        .replace('<html lang="id">', `<html lang="id" data-branch="${branch.id}">`),
  }
}

export default defineConfig(({ mode, command }) => {
  if (!isBranchId(mode)) {
    throw new Error(`Cabang "${mode}" tidak dikenal. Pakai --mode mdl atau --mode arcadia.`)
  }
  const branch = BRANCHES[mode]
  const key = loadEnv(mode, import.meta.dirname).VITE_SUPABASE_KEY
  const problem = command === 'build' && key ? publicKeyProblem(key, branch.supabaseUrl) : null
  if (problem) throw new Error(problem)
  // Browser menyimpan berkas ini cukup lama, jadi alamatnya ikut berubah kalau isinya berubah.
  const pushWorker = `/push-sw.js?v=${createHash('sha256').update(readFileSync(`${import.meta.dirname}/public/push-sw.js`)).digest('hex').slice(0, 8)}`
  // Diisi oleh npm run docker:mdl dan docker:arcadia.
  const docker = process.env.SUPABASE_LOKAL
  // Hanya untuk server dev. Hasil build tidak pernah tahu ada data ekspor.
  const realData = command === 'serve' ? loadEnv(mode, import.meta.dirname, 'DATA_ASLI').DATA_ASLI : undefined

  return {
    define: { __BRANCH__: JSON.stringify(branch.id), 'import.meta.env.VITE_REAL_COPY': JSON.stringify(realData ? 'ya' : '') },
    // Cache terpisah supaya server Arcadia, MDL, dan server data contoh bisa jalan bersamaan. Kalau berbagi, pustakanya saling menimpa dan halaman yang sedang terbuka galat.
    cacheDir: `node_modules/.vite-${branch.id}${realData ? '' : '-contoh'}`,
    // Hasil build bukan bagian dari halaman yang sedang dibuka, jadi tidak perlu memuat ulang browser.
    server: { watch: { ignored: ['**/dist/**'] } },
    resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((name) => [name, `${import.meta.dirname}/src/lib/unused.ts`])) },
    build: { outDir: `dist/${branch.id}`, emptyOutDir: true },
    plugins: [
      react(),
      tailwindcss(),
      branchHtml(branch),
      docker ? dockerDatabase(JSON.parse(docker) as DockerKeys) : localDatabase(branch.id, realData),
      VitePWA({
        // Versi baru menunggu persetujuan petugas supaya absen tidak terpotong.
        registerType: 'prompt',
        includeAssets: ['apple-touch-icon.png', 'logo-bkr.webp'],
        manifest: {
          id: '/',
          name: branch.appTitle,
          short_name: branch.shortTitle,
          description: `Absensi sekolah minggu Banten Kids Revival ${branch.name}`,
          lang: 'id',
          start_url: '/',
          display: 'standalone',
          background_color: branch.themeColor,
          theme_color: branch.themeColor,
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Pembaca QR (.wasm) hanya dipasang di cabang yang memakai scan.
          globPatterns: [`**/*.{js,css,html,woff2,svg,webp${branch.features.scan ? ',wasm' : ''}}`],
          // Hanya dipakai superadmin saat mencetak, jadi tidak ikut dipasang di HP petugas.
          globIgnores: ['**/zxing_writer*.wasm', '**/kartu-*.webp', 'push-sw.js'],
          importScripts: branch.features.serviceSchedule ? [pushWorker] : [],
          navigateFallback: '/index.html',
        },
      }),
    ],
  }
})
