import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { CACHE_KEY } from '../data/cache-key'
import { startServer, type TestServer } from '../test/app'
import { text } from '../text/id'

const copy = text.connection
const LIVE = branch.id === 'arcadia' ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
afterEach(() => vi.restoreAllMocks())

const say = (event: 'online' | 'offline') => act(async () => void window.dispatchEvent(new Event(event)))
const today = () => screen.findByRole('heading', { name: 'Shalom, Kak Aurel!' })
/** HP tahu jaringannya tidak ada. */
async function cutNetwork() {
  server.online = false
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await say('offline')
}
async function restore() {
  vi.restoreAllMocks()
  server.online = true
  server.down = false
  await say('online')
}

describe('Garis di atas layar menyebut sebabnya', () => {
  beforeEach(async () => {
    await server.openAs('pembina', '/')
    await today()
  })
  it('jaringan HP mati: langsung terlihat, lalu hilang sesudah tersambung lagi', async () => {
    expect(screen.queryByText(/Ini data/)).toBeNull()
    await cutNetwork()
    expect(screen.getByText('Tidak ada internet. Ini data pukul 09.20.')).toBeInTheDocument()
    await restore()
    expect(await screen.findByText(copy.back)).toBeInTheDocument()
    expect(screen.queryByText(/Ini data/)).toBeNull()
    await waitFor(() => expect(screen.queryByText(copy.back)).toBeNull(), { timeout: 4000 })
  })
  it('ada Wi-Fi tetapi internetnya tidak jalan', async () => {
    server.online = false
    await say('online')
    expect(await screen.findByText('Tidak bisa tersambung. Ini data pukul 09.20.', {}, { timeout: 4000 })).toBeInTheDocument()
  })
  it('internet jalan tetapi databasenya mati', async () => {
    server.down = true
    await say('online')
    expect(await screen.findByText('Server sedang gangguan. Ini data pukul 09.20.', {}, { timeout: 4000 })).toBeInTheDocument()
    await restore()
    expect(await screen.findByText(copy.back)).toBeInTheDocument()
  })
  it('satu permintaan yang gagal tidak dianggap putus', async () => {
    server.loseAnswer = 'app_context'
    await say('online')
    await waitFor(() => expect(server.calls.filter((call) => call.includes('app_branch')).length).toBeGreaterThan(1), { timeout: 4000 })
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)))
    expect(screen.queryByText(/Ini data/)).toBeNull()
  })
  it('data dari hari lain disebut dengan tanggalnya', async () => {
    await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).toContain('today'), { timeout: 3000 })
    cleanup()
    const later = Date.now() + 2 * 86_400_000
    vi.spyOn(Date, 'now').mockImplementation(() => later)
    await cutNetwork()
    vi.spyOn(Date, 'now').mockImplementation(() => later)
    server.open()
    expect(await screen.findByText('Tidak ada internet. Ini data 27 Desember 2026 pukul 09.20.')).toBeInTheDocument()
  })
})

it('halaman yang gagal dimuat terisi sendiri begitu tersambung', async () => {
  await server.openAs('pembina', '/')
  await today()
  await cutNetwork()
  server.open('/anak')
  expect(await screen.findByRole('heading', { name: copy.internet.title }, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByText(copy.internet.body)).toBeInTheDocument()
  await restore()
  expect(await screen.findByText('Dominic Suryanto', {}, { timeout: 4000 })).toBeInTheDocument()
})

it('akun yang belum pernah dibuka di HP ini masuk sendiri begitu tersambung', async () => {
  await cutNetwork()
  server.openSignedIn('pembina')
  expect(await screen.findByRole('heading', { name: copy.internet.title }, { timeout: 4000 })).toBeInTheDocument()
  await restore()
  expect(await screen.findByRole('heading', { name: 'Shalom, Kak Aurel!' }, { timeout: 4000 })).toBeInTheDocument()
})

it('absen yang tertahan menyebut sebabnya, lalu dikabarkan sudah terkirim', { timeout: 30_000 }, async () => {
  const id = await server.serviceId(LIVE)
  const user = await server.openAs('pembina', `/absen/${id}`)
  await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
  const row = await screen.findByRole('button', { name: /^Dominic Suryanto/ })
  server.down = true
  await user.click(row)
  expect(await screen.findByText('Server sedang gangguan. 1 absen belum terkirim', {}, { timeout: 5000 })).toBeInTheDocument()
  await restore()
  // Paling lambat dikirim ulang setelah 10 detik (RETRY_MS), kalau laptopnya sedang sibuk waktu tersambung lagi.
  expect(await screen.findByText('1 absen sudah terkirim', {}, { timeout: 12_000 })).toBeInTheDocument()
  expect(await server.query("select 1 from public.attendance where service_id = $1 and kid_id = 'HVSA-3318'", [id])).toHaveLength(1)
})

it('formulir yang dikirim tanpa internet menyebut sebabnya, dan isiannya tetap ada', async () => {
  const user = await server.openAs('pembina', '/anak/baru')
  await user.type(await screen.findByLabelText('Nama Lengkap'), 'Contoh Nama')
  await cutNetwork()
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText(`${copy.internet.title}. ${copy.internet.body}`)).toBeInTheDocument()
  expect(screen.getByLabelText('Nama Lengkap')).toHaveValue('Contoh Nama')
})
