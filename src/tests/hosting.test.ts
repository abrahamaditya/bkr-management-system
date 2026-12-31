import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface VercelConfig {
  rewrites: { source: string; destination: string }[]
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as VercelConfig

describe('Pengaturan hosting', () => {
  it('membuka aplikasi untuk alamat halaman, dan 404 untuk berkas yang tidak ada', () => {
    const [page] = config.rewrites
    const opensApp = (path: string) => new RegExp(`^${page!.source}$`).test(path)
    expect(['/', '/anak', '/anak/KZTR-4821', '/kegiatan/1/laporan'].filter((path) => !opensApp(path))).toEqual([])
    expect(['/assets/index-lama1234.js', '/sw.js', '/manifest.webmanifest'].filter(opensApp)).toEqual([])
  })

  it('hanya menyimpan lama isi folder assets, supaya HP tidak tertahan di versi lama', () => {
    expect(config.headers.map((rule) => rule.source)).toEqual(['/assets/(.*)'])
  })
})
