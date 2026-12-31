import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { OUTBOX_KEY } from '../data/cache-key'
import { startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const LIVE = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II'
const START = isArcadia ? 4 : 2
const DOMINIC = 'HVSA-3318'
let server: TestServer
let serviceId: string
beforeEach(async () => {
  server = await startServer()
  serviceId = await server.serviceId(LIVE)
})

afterEach(() => vi.restoreAllMocks())

const sent = () => server.calls.filter((call) => call.includes('rpc/record_attendance')).length
const saved = async () =>
  server.query<{ method: string; at: string }>(
    "select method, to_char(attended_at at time zone 'Asia/Jakarta', 'HH24:MI') as at from public.attendance where service_id = $1 and kid_id = $2",
    [serviceId, DOMINIC],
  )
const queued = () => JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]') as { kidId: string; refused?: string }[]
const reconnect = () => act(async () => void window.dispatchEvent(new Event('online')))
const row = () => screen.getByRole('button', { name: /^Dominic Suryanto/ })
/** Data di HP disimpan sesaat setelah diterima. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 1000)))
async function openSearch() {
  const user = await server.openAs('pembina', `/absen/${serviceId}`)
  await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
  await screen.findByRole('button', { name: /^Dominic Suryanto/ })
  return user
}

describe('Absen saat internet putus', () => {
  it('AB-15 absen susulan juga menunggu di HP, lalu tetap diterima', async () => {
    await server.setClock('12:00')
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    await user.click(await screen.findByRole('button', { name: 'Absen Susulan' }))
    await screen.findByRole('button', { name: /^Dominic Suryanto/ })
    server.online = false
    await user.click(row())
    expect(row()).toHaveAttribute('aria-pressed', 'true')
    expect(await saved()).toEqual([])
    server.online = true
    await reconnect()
    await waitFor(async () => expect(await saved()).toEqual([{ method: 'Manual', at: '12:00' }]))
    expect(queued()).toEqual([])
  })
  it('langsung tercatat di HP, terkirim saat tersambung, dan memakai jam saat diabsen', async () => {
    const user = await openSearch()
    server.online = false
    await user.click(row())
    expect(row()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Hadir pukul 09.20')).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`, ${START + 1} anak hadir`))).toBeInTheDocument()
    expect(await screen.findByText('Tidak bisa tersambung. 1 absen belum terkirim')).toBeInTheDocument()
    expect(screen.getByText('Hadir pukul 09.20, belum terkirim')).toBeInTheDocument()
    expect(await saved()).toEqual([])

    await server.setClock('09:50')
    // Jam HP ikut maju selama menunggu.
    const list = queued()
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.map((item) => ({ ...item, at: '2026-12-27T01:50:30.000Z' }))))
    server.online = true
    await reconnect()
    await waitFor(() => expect(queued()).toEqual([]))
    expect(await saved()).toEqual([{ method: 'Manual', at: '09:20' }])
    await waitFor(() => expect(screen.queryByText(/1 absen belum terkirim/)).not.toBeInTheDocument())
    expect(row()).toHaveAttribute('aria-pressed', 'true')
  })

  it('jawaban yang hilang di jalan tidak membuat absen dobel atau laporan salah', async () => {
    const user = await openSearch()
    server.loseAnswer = 'record_attendance'
    await user.click(row())
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect(queued()).toHaveLength(1)
    server.loseAnswer = null
    await reconnect()
    await waitFor(() => expect(queued()).toEqual([]))
    expect(sent()).toBe(2)
    expect(await saved()).toHaveLength(1)
    expect(screen.getByText('Hadir pukul 09.20')).toBeInTheDocument()
    expect(screen.queryByText(/^Sudah absen/)).not.toBeInTheDocument()
  })

  it('permintaan yang menggantung ditinggalkan dan dikirim ulang', async () => {
    const user = await openSearch()
    const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const control = new AbortController()
      setTimeout(() => control.abort(), 100)
      return control.signal
    })
    server.hold = { match: 'record_attendance', until: new Promise(() => {}) }
    await user.click(row())
    await waitFor(() => expect(sent()).toBe(1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect(limit).toHaveBeenCalledWith(10_000)
    expect(queued()).toHaveLength(1)
    server.hold = null
    await reconnect()
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect(queued()).toEqual([])
  })

  it('absen yang belum sempat dikirim bisa dibatalkan tanpa internet', async () => {
    const user = await openSearch()
    server.online = false
    await user.click(screen.getByRole('button', { name: /^Calista Darmadi/ }))
    await user.click(row())
    await user.click(await screen.findByRole('button', { name: 'Batalkan' }))
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'false'))
    expect(queued().map((item) => item.kidId)).toEqual(['QWEN-7750'])
  })

  it('absen yang mungkin sudah sampai tidak dianggap batal selama belum tersambung', async () => {
    const user = await openSearch()
    server.loseAnswer = 'attendance'
    await user.click(row())
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    server.online = false
    await user.click(await screen.findByRole('button', { name: 'Batalkan' }))
    expect(await screen.findByText('Absen Dominic Suryanto belum dibatalkan')).toBeInTheDocument()
    expect(row()).toHaveAttribute('aria-pressed', 'true')
    expect(queued()).toHaveLength(1)
  })

  it('tetap terkirim setelah aplikasi ditutup dan dibuka lagi di layar lain', async () => {
    const user = await openSearch()
    server.online = false
    await user.click(row())
    expect(queued()).toHaveLength(1)
    server.online = true
    server.open('/kegiatan')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
    expect(queued()).toEqual([])
  })

  it('layar absen tetap bisa dibuka dari data di HP', async () => {
    await server.openAs('pembina', '/')
    await screen.findByRole('heading', { name: LIVE })
    await settle()
    server.open('/anak')
    await screen.findByText('Dominic Suryanto')
    await settle()
    server.online = false
    server.open(`/absen/${serviceId}`)
    expect(await screen.findByRole('heading', { name: LIVE })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dominic Suryanto/ }))
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'true'))
  })
})

describe('Absen yang ditolak database', () => {
  it('petugas diberi tahu dan bisa membaca alasannya', async () => {
    const user = await openSearch()
    server.online = false
    await user.click(row())
    await server.query('delete from public.services where id = $1', [serviceId])
    server.online = true
    await reconnect()
    expect(await screen.findByText('1 absen tidak bisa disimpan')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lihat Daftarnya' }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByText('Kegiatannya sudah dihapus.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Hapus Dominic Suryanto dari daftar' }))
    expect(screen.queryByText('1 absen tidak bisa disimpan')).not.toBeInTheDocument()
    expect(queued()).toEqual([])
  })
})

describe('Keluar dengan absen yang belum terkirim', () => {
  it('meminta konfirmasi, lalu mengirimnya setelah masuk lagi, tanpa menyimpan nama anak', async () => {
    const user = await openSearch()
    await settle()
    server.online = false
    await user.click(row())
    server.open('/rekap')
    await user.click(await screen.findByRole('button', { name: 'Keluar' }))
    const sheet = screen.getByRole('dialog', { name: '1 Absen Belum Terkirim' })
    await user.click(within(sheet).getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(queued()).toHaveLength(1)
    expect(JSON.stringify({ ...localStorage })).not.toContain('Dominic')
    server.online = true
    await server.openAs('superadmin', '/')
    await waitFor(async () => expect(await saved()).toHaveLength(1))
  })
})
