import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { codeOf } from '../data/api'
import { CACHE_KEY } from '../data/cache-key'
import { connect } from '../lib/supabase'
import { startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const setBranch = (name: string) => server.query('update public.app_settings set branch = $1', [name])
const askedRole = () => server.calls.some((call) => call.includes('/rpc/my_account'))

const today = () => screen.findByRole('heading', { name: 'Shalom, Kak Aurel!' })

it('permintaan yang tidak dijawab dihentikan setelah 20 detik, supaya layarnya tidak menunggu selamanya', async () => {
  const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort())
  const hanging: typeof fetch = (_, init) => new Promise((_, reject) => init!.signal!.aborted && reject(new DOMException('', 'TimeoutError')))
  const { error, status } = await connect('http://supabase.test', 'kunci-publik', hanging).rpc('today_overview')
  expect(limit).toHaveBeenCalledWith(20_000)
  expect(codeOf(error!, status)).toBe('offline')
})

describe('Sesudah masuk', () => {
  beforeEach(async () => {
    await server.openAs('pembina', '/')
    await today()
    await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).toContain('today'), { timeout: 3000 })
    cleanup()
    server.calls.length = 0
  })

  it('tetap masuk saat aplikasi dibuka lagi', async () => {
    server.open()
    expect(await today()).toBeInTheDocument()
    await waitFor(() => expect(askedRole()).toBe(true))
    expect(await today()).toBeInTheDocument()
  })
  it('HI-4 salinan di HP yang jamnya pernah terlalu maju tetap diganti data terbaru', async () => {
    server.open('/anak')
    await screen.findByText('Dominic Suryanto')
    await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).toContain('Dominic Suryanto'), { timeout: 3000 })
    cleanup()
    const kept = JSON.parse(localStorage.getItem(CACHE_KEY)!)
    for (const query of kept.state.queries) query.state.dataUpdatedAt = Date.now() + 5 * 3_600_000
    localStorage.setItem(CACHE_KEY, JSON.stringify(kept))
    await server.query("update public.kids set name = 'Nama Terbaru' where name = 'Dominic Suryanto'")
    server.open('/anak')
    expect(await screen.findByText('Nama Terbaru')).toBeInTheDocument()
  })
  it('tetap terbuka saat internet putus, termasuk ketika sesinya sudah kedaluwarsa', async () => {
    const key = `bkr-${branch.id}-sesi`
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: 1 }))
    server.online = false
    server.open()
    expect(screen.getByRole('heading', { name: 'Shalom, Kak Aurel!' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 4 }).length).toBeGreaterThan(2)
  })
  it('saat internet putus, data terakhir tampil dengan jamnya', async () => {
    server.online = false
    server.open()
    expect(await screen.findByText('Tidak bisa tersambung. Ini data pukul 09.20.', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 4 }).length).toBeGreaterThan(2)
  })
  it('akses yang dicabut saat aplikasi terbuka mengembalikan ke halaman masuk', async () => {
    server.open('/anak/baru')
    await userEvent.type(await screen.findByLabelText('Nama Lengkap'), 'Contoh')
    await waitFor(() => expect(askedRole()).toBe(true))
    await server.query("update public.profiles set status = 'nonaktif' where role = 'pembina'")
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Akun ini tidak aktif', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(Object.keys(localStorage)).toEqual([`bkr-${branch.id}-sesi`])
  })
  it('akses yang dicabut langsung mengeluarkan akun', async () => {
    await server.query("update public.profiles set status = 'nonaktif' where role = 'pembina'")
    server.open()
    expect(await screen.findByText('Akun ini tidak aktif')).toBeInTheDocument()
    expect(Object.keys(localStorage)).toEqual([`bkr-${branch.id}-sesi`])
  })
  it('database yang tertukar menutup aplikasi walaupun sudah masuk', async () => {
    await setBranch(branch.id === 'mdl' ? 'arcadia' : 'mdl')
    server.open()
    expect(await screen.findByRole('heading', { name: 'Aplikasi salah sambung' })).toBeInTheDocument()
  })
  it('keluar saat sinyal lambat tidak membuka aplikasi lagi', async () => {
    let release = () => {}
    server.hold = { match: '/rpc/my_account', until: new Promise((resolve) => (release = resolve)) }
    server.open('/rekap')
    await waitFor(() => expect(askedRole()).toBe(true))
    await userEvent.click(screen.getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    release()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(screen.getByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(localStorage).toHaveLength(0)
  })
  it('keluar hanya di HP ini', async () => {
    server.open('/rekap')
    await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }))
    expect(await screen.findByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(server.calls).toContain('POST /auth/v1/logout?scope=local')
    expect(localStorage).toHaveLength(0)
  })
})
