import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { watchDevice } from '../lib/device'
import { heading, sampleAccount, startServer, type TestServer } from '../test/app'

const hasNotices = branch.features.serviceSchedule
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
afterEach(() => vi.unstubAllGlobals())
const kept = () => JSON.parse(localStorage.getItem('bkr-perangkat') ?? '{}')
const toggle = (name: RegExp) => screen.findByRole('switch', { name })

describe('Tampilan', () => {
  afterEach(() => void delete document.documentElement.dataset.theme)
  const phoneIs = (dark: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: dark && query.includes('dark'), addEventListener() {}, removeEventListener() {} }))
  const isDark = () => document.documentElement.dataset.theme === 'dark'

  it.each([true, false])('bawaannya mengikuti HP (gelap: %s)', async (dark) => {
    phoneIs(dark)
    watchDevice()
    await server.openAs('pembina', '/pengaturan')
    expect(await screen.findByRole('radio', { name: 'Ikuti perangkat' })).toBeChecked()
    expect(isDark()).toBe(dark)
  })
  it('pilihan sendiri mengalahkan pilihan HP, dan tetap dipakai setelah keluar', async () => {
    phoneIs(false)
    watchDevice()
    const user = await server.openAs('pembina', '/pengaturan')
    await user.click(await screen.findByRole('radio', { name: 'Gelap' }))
    expect(isDark()).toBe(true)
    await server.openAs('pembina', '/menu')
    await user.click(await screen.findByRole('button', { name: 'Keluar' }))
    await screen.findByRole('button', { name: 'Masuk dengan Google' })
    expect(isDark()).toBe(true)
    expect(kept()).toMatchObject({ theme: 'dark' })
  })
})

describe('Suara dan getar', () => {
  it('mengatur volume dan jenis suara, dan pilihannya hilang waktu suara dimatikan', async () => {
    const user = await server.openAs('pembina', '/pengaturan')
    fireEvent.change(await screen.findByRole('slider', { name: 'Volume' }), { target: { value: '90' } })
    await user.click(screen.getByRole('button', { name: 'Lonceng' }))
    expect(screen.getByRole('button', { name: 'Lonceng' })).toHaveAttribute('aria-pressed', 'true')
    expect(kept()).toMatchObject({ volume: 90, tone: 'lonceng', sound: true })
    for (const name of ['Berhasil absen', 'Sudah absen', 'Gagal']) expect(screen.getByRole('button', { name })).toBeEnabled()
    await user.click(await toggle(/^Suara waktu absen/))
    expect(screen.queryByRole('slider')).toBeNull()
    expect(kept()).toMatchObject({ sound: false, volume: 90 })
  })
  it('tombol suara di layar absen memakai pengaturan yang sama', async () => {
    const id = await server.serviceId(branch.id === 'arcadia' ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II')
    const user = await server.openAs('pembina', `/absen/${id}`)
    await user.click(await screen.findByRole('button', { name: /suara/i }))
    await server.openAs('pembina', '/pengaturan')
    expect(await toggle(/^Suara waktu absen/)).not.toBeChecked()
  })
})

it.runIf(!hasNotices)('Arcadia tidak punya jadwal pelayanan, jadi tidak ada notifikasi', async () => {
  await server.openAs('pembina', '/pengaturan')
  await heading('Tampilan')
  expect(screen.queryByRole('heading', { name: 'Notifikasi' })).toBeNull()
  expect(server.calls.some((call) => call.includes('push'))).toBe(false)
})

describe.runIf(hasNotices)('Notifikasi', () => {
  const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/contoh'
  let permission: NotificationPermission
  let answer: NotificationPermission
  let subscription: { endpoint: string } | null
  const listeners = new Set<(event: MessageEvent) => void>()
  const unsubscribe = vi.fn(async () => ((subscription = null), true))

  beforeEach(() => {
    ;[permission, answer, subscription] = ['default', 'granted', null]
    listeners.clear()
    unsubscribe.mockClear()
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BPcMbnWQL5GOYX_5LKZXT6sLmHiMsJSiEvIFvfcDvX7IZ9qqtq68onpTPEYmyxSQNiH7UD_98AUcQ12kBoxz_0s')
    const pushManager = {
      getSubscription: async () => subscription,
      subscribe: async () =>
        (subscription = Object.assign({ endpoint: ENDPOINT, options: { applicationServerKey: null }, unsubscribe, toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'kunci', auth: 'rahasia' } }) })),
    }
    const registration = { pushManager }
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('Notification', { get permission() { return permission }, requestPermission: async () => (permission = answer) })
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: async () => registration,
        ready: Promise.resolve(registration),
        getRegistration: async () => registration,
        addEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.delete(listener),
      },
    })
  })
  afterEach(() => {
    // Ditutup selagi tiruannya masih ada, seperti di browser.
    cleanup()
    vi.unstubAllEnvs()
    delete (navigator as { serviceWorker?: unknown }).serviceWorker
  })
  const devices = () => server.query<{ user_id: string; silent: boolean }>('select user_id, silent from public.push_devices')
  const PEMBINA = sampleAccount('pembina').id
  const turnOn = async () => {
    const user = await server.openAs('pembina', '/pengaturan')
    await user.click(await toggle(/^Notifikasi di perangkat ini/))
    await heading('Yang Dikabarkan')
    return user
  }

  it('NT-5 dinyalakan, dipilih jenisnya, dicoba, lalu dimatikan', async () => {
    const user = await turnOn()
    expect(await devices()).toEqual([{ user_id: PEMBINA, silent: false }])
    for (const name of [/^Jadwal terbit atau berubah/, /^Sehari sebelum bertugas/, /^5 menit sebelum doa persiapan/]) expect(await toggle(name)).toBeChecked()

    await user.click(await toggle(/^Sehari sebelum bertugas/))
    await waitFor(async () => expect(await server.query('select jadwal, besok, doa from public.notice_choices')).toEqual([{ jadwal: true, besok: false, doa: true }]))
    await user.click(await toggle(/^Tanpa bunyi/))
    await waitFor(async () => expect(await devices()).toEqual([{ user_id: PEMBINA, silent: true }]))
    await user.click(screen.getByRole('button', { name: 'Kirim contoh' }))
    await waitFor(async () => expect(await server.query('select kind from public.notices')).toEqual([{ kind: 'coba' }]))

    await user.click(await toggle(/^Notifikasi di perangkat ini/))
    await waitFor(async () => expect(await devices()).toEqual([]))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Yang Dikabarkan' })).toBeNull())
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
  it('NT-6 keluar dari akun menghapus HP ini', async () => {
    const user = await turnOn()
    await server.openAs('pembina', '/laporan')
    await user.click(await screen.findByRole('button', { name: 'Keluar' }))
    await screen.findByRole('button', { name: 'Masuk dengan Google' })
    await waitFor(async () => expect(await devices()).toEqual([]))
  })
  it('NT-6 akun lain yang masuk di HP yang sama menjadi pemiliknya', async () => {
    await turnOn()
    await server.openAs('superadmin', '/')
    await waitFor(async () => expect((await devices()).map((device) => device.user_id)).toEqual([sampleAccount('superadmin').id]))
  })
  it('izin yang ditolak dijelaskan cara membukanya', async () => {
    answer = 'denied'
    const user = await server.openAs('pembina', '/pengaturan')
    await user.click(await toggle(/^Notifikasi di perangkat ini/))
    expect(await screen.findByText(/^Notifikasi diblokir di browser ini/)).toBeInTheDocument()
    expect(await devices()).toEqual([])
  })
  it('di iPhone yang belum dipasang, langkah memasangnya ditampilkan', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    await server.openAs('pembina', '/pengaturan')
    expect(await screen.findByText(/Pilih Tambah ke Layar Utama/)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /^Notifikasi di perangkat ini/ })).toBeNull()
    vi.restoreAllMocks()
  })
  it('Jadwal Saya mengajak menyalakannya, dan ajakannya hilang setelah menyala', async () => {
    const user = await server.openAs('pembina', '/jadwal-saya')
    await user.click(await screen.findByRole('link', { name: /^Ingatkan saya sebelum bertugas/ }))
    await user.click(await toggle(/^Notifikasi di perangkat ini/))
    await heading('Yang Dikabarkan')
    await server.openAs('pembina', '/jadwal-saya')
    await heading('Minggu, 27 Desember 2026')
    await waitFor(() => expect(server.calls.filter((call) => call.includes('push_settings')).length).toBeGreaterThan(2))
    expect(screen.queryByRole('link', { name: /^Ingatkan saya/ })).toBeNull()
  })
  it('notifikasi yang diketuk membuka halamannya di aplikasi yang sudah terbuka', async () => {
    await server.openAs('pembina', '/')
    await heading('Halo, Kak Aurel!')
    act(() => listeners.forEach((listener) => listener(new MessageEvent('message', { data: { type: 'buka', url: '/jadwal-saya' } }))))
    expect(await heading('Jadwal Saya')).toBeInTheDocument()
  })
})
