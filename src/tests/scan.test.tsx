import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { CACHE_KEY } from '../data/cache-key'
import type { startScanner } from '../lib/scanner'
import { announced, startServer, type TestServer } from '../test/app'

const LIVE = 'Ibadah Reguler II'
const DOMINIC = 'HVSA-3318'
let read: (code: string) => void
let opened = 0
vi.mock('../lib/scanner', () => ({
  startScanner: ((_, onCode, onState) => {
    read = onCode
    opened++
    onState('ready')
    return () => {}
  }) satisfies typeof startScanner,
}))

// AB-6: hanya MDL yang memakai scan.
describe.skipIf(branch.id === 'arcadia')('Scan kartu', () => {
  let server: TestServer
  let serviceId: string
  beforeEach(async () => {
    server = await startServer()
    serviceId = await server.serviceId(LIVE)
    await server.openAs('pembina', `/absen/${serviceId}`)
    await screen.findByText('Arahkan ke QR di kartu anak')
    await screen.findByRole('button', { name: /^Belum Hadir \d/ })
  })
  const scan = (code: string) => act(async () => read(code))
  const saved = () => server.query<{ kid_id: string; method: string }>('select kid_id, method from public.attendance where service_id = $1', [serviceId])

  it('AB-5 nama muncul sebelum database menjawab, AB-8 tercatat sebagai Scan QR', async () => {
    let answer = () => {}
    server.hold = { match: 'record_attendance', until: new Promise((resolve) => { answer = resolve }) }
    await scan(DOMINIC)
    expect(announced()).toContain('Dominic SuryantoHadir pukul 09.20')
    expect((await saved()).some((row) => row.kid_id === DOMINIC)).toBe(false)
    answer()
    await waitFor(async () => expect(await saved()).toContainEqual({ kid_id: DOMINIC, method: 'Scan QR' }))
    expect(announced()).toContain('Hadir pukul 09.20')
  })

  it('AB-13 dan AB-14 pengingatnya ikut hasil scan dan tetap terlihat sampai anak berikutnya', async () => {
    // Hanya menghitung penutup hasil scan, karena setiap permintaan ke server juga punya batas waktu sendiri.
    const start = globalThis.setTimeout
    let closing = 0
    const timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((...call: Parameters<typeof setTimeout>) => {
      if (new Error().stack!.includes('Attend.tsx')) closing++
      return start(...call)
    }) as typeof setTimeout)
    await scan(DOMINIC)
    expect(announced()).toContain('Data belum lengkapTanyakan nomor HP.Lengkapi DataKartu belum diambilKartunya sudah dicetak.Sudah Diambil')
    expect(closing).toBe(0)
    // Benaya datanya lengkap dan kartunya sudah diambil, jadi hasilnya hilang sendiri seperti biasa.
    await scan('MPLD-1093')
    expect(announced()).toContain('Benaya Kurnia')
    expect(announced()).not.toMatch(/Data belum lengkap|Kartu belum diambil/)
    expect(closing).toBe(1)
    // Kartu yang sama discan lagi, pengingatnya muncul lagi.
    await scan(DOMINIC)
    expect(announced()).toContain('Sudah absen pukul 09.20')
    expect(announced()).toContain('Kartu belum diambil')
    timers.mockRestore()
  })

  it('AB-7 huruf kecil dan spasi di QR tetap dikenali', async () => {
    await scan(` ${DOMINIC.toLowerCase()}\n`)
    expect(announced()).toContain('Dominic Suryanto')
  })

  it('banyak kartu berturut-turut semuanya tersimpan', async () => {
    const kids = await server.query<{ id: string }>('select id from public.kids')
    for (const { id } of kids) await scan(id)
    await waitFor(async () => expect(await saved()).toHaveLength(kids.length))
    expect(await screen.findByText(new RegExp(`, ${kids.length} anak hadir`))).toBeInTheDocument()
  })

  it('anak yang baru didaftarkan lewat HP lain tetap bisa absen', async () => {
    await server.query("insert into public.kids (id, name) values ('BARU-0001', 'Anak Baru')")
    await scan('BARU-0001')
    await waitFor(() => expect(announced()).toContain('Anak BaruHadir pukul 09.20'))
    expect(await saved()).toContainEqual({ kid_id: 'BARU-0001', method: 'Scan QR' })
  })

  describe('layar dibuka tanpa internet', () => {
    const reconnect = () =>
      act(async () => {
        server.online = true
        window.dispatchEvent(new Event('offline'))
        window.dispatchEvent(new Event('online'))
      })
    /** Jaringan asli tidak menjawab seketika. */
    const slowList = () => {
      let answer = () => {}
      server.hold = { match: '"attendance"', until: new Promise((resolve) => { answer = resolve }) }
      return () => answer()
    }
    const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

    beforeEach(async () => {
      // Data di HP disimpan sesaat setelah diterima.
      server.open('/')
      await screen.findByRole('heading', { name: LIVE })
      await pause(1000)
      server.open('/anak')
      await screen.findByText('Dominic Suryanto')
      await pause(1000)
      // Kegiatan ini belum pernah dibuka di HP ini, jadi yang tersimpan hanya jadwalnya.
      const kept = JSON.parse(localStorage.getItem(CACHE_KEY)!)
      kept.state.queries = kept.state.queries.filter((query: { queryKey: string[] }) => query.queryKey[0] !== 'attendance')
      localStorage.setItem(CACHE_KEY, JSON.stringify(kept))
      server.online = false
      server.open(`/absen/${serviceId}`)
      await screen.findByText('Arahkan ke QR di kartu anak')
    })

    it('kamera tetap menyala saat tersambung lagi', async () => {
      const before = opened
      const answer = slowList()
      await reconnect()
      await pause(200)
      expect(screen.getByText('Arahkan ke QR di kartu anak')).toBeInTheDocument()
      answer()
      expect(await screen.findByText(/, 2 anak hadir/)).toBeInTheDocument()
      expect(opened).toBe(before)
    })

    it('jumlah hadir tidak turun selama antrean dikirim', async () => {
      for (const id of [DOMINIC, 'QWEN-7750', 'LOPB-9042']) await scan(id)
      expect(screen.getByText(/, 3 anak hadir/)).toBeInTheDocument()
      const answer = slowList()
      await reconnect()
      await waitFor(async () => expect(await saved()).toHaveLength(5))
      await pause(200)
      expect(screen.getByText(/, 3 anak hadir/)).toBeInTheDocument()
      answer()
      expect(await screen.findByText(/, 5 anak hadir/)).toBeInTheDocument()
    })
  })

  it('kartu yang tidak terdaftar menyebut ID-nya', async () => {
    await scan('ZZZZ-9999')
    expect(await screen.findByText('Kartu ini tidak terdaftar')).toBeInTheDocument()
    expect(screen.getByText('Tidak ada anak dengan ID ZZZZ-9999.')).toBeInTheDocument()
    expect(await saved()).toHaveLength(2)
  })

  it('kalau absennya baru dibatalkan di HP lain, scan mencatatnya lagi', async () => {
    await server.query("delete from public.attendance where service_id = $1 and kid_id = 'KZTR-4821'", [serviceId])
    await scan('KZTR-4821')
    expect(await screen.findByText('Hadir pukul 09.20')).toBeInTheDocument()
    expect(await saved()).toContainEqual({ kid_id: 'KZTR-4821', method: 'Scan QR' })
  })
})
