import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { announced, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const LIVE = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II'
const MAIN = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler I'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const openLive = async (role: 'pembina' | 'superadmin' = 'pembina') => server.openAs(role, `/absen/${await server.serviceId(LIVE)}`)
const button = (name: string | RegExp) => screen.findByRole('button', { name })

describe('Hari Ini', () => {
  it('HI-1 mengurutkan kegiatan dari jam paling awal, HI-4 memakai tanggal server', async () => {
    await server.openAs('pembina', '/')
    const names = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent)
    expect(names).toEqual(
      isArcadia
        ? ['Ibadah Anak Pagi', 'Menara Doa', 'Ibadah Anak Sore']
        : ['Ibadah Reguler I', 'English Service II', 'Ibadah Reguler II', 'Ibadah Reguler III', 'Ibadah Reguler IV', 'Ibadah Reguler V'],
    )
    expect(screen.getByText('Minggu, 27 Desember 2026')).toBeInTheDocument()
  })
  it('AB-1 hanya kegiatan yang sedang buka punya tombol Absen', async () => {
    await server.openAs('pembina', '/')
    expect(await screen.findAllByRole('link', { name: /^Absen (Ibadah|English|Menara)/ })).toHaveLength(isArcadia ? 1 : 2)
  })
  it('anak yang hadir di dua kegiatan dihitung sekali', async () => {
    await server.openAs('pembina', '/')
    const today = await screen.findByRole('region', { name: isArcadia ? '3 Kegiatan Hari Ini' : '6 Kegiatan Hari Ini' })
    expect(within(today).getByText(isArcadia ? '4 anak hadir' : '5 anak hadir')).toBeInTheDocument()
    // Penjelasannya hanya muncul kalau memang ada anak yang datang dua kali.
    expect(within(today).queryByText('Datang dua kali dihitung sekali.') !== null).toBe(!isArcadia)
  })
  it('tanpa kegiatan, menawarkan menambah kegiatan', async () => {
    await server.query("delete from public.services where service_date = '2026-12-27'")
    await server.openAs('pembina', '/')
    expect(await heading('Tidak ada kegiatan hari ini')).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: 'Tambah kegiatan' })) expect(link).toHaveAttribute('href', '/kegiatan/baru')
    // Yang terakhir selesai tetap bisa dibuka dari sini.
    const last = await screen.findByRole('region', { name: 'Terakhir, Minggu, 20 Desember 2026' })
    const [expected] = await server.query<{ id: string; n: number }>(
      `select s.id, (select count(*)::int from public.attendance a where a.service_id = s.id) as n from public.services s where service_date = '2026-12-20' order by start_time limit 1`,
    )
    const first = within(last).getAllByRole('link')[0]!
    expect(first).toHaveAttribute('href', `/absen/${expected!.id}`)
    expect(first).toHaveTextContent(`${expected!.n} anak`)
    expect(screen.queryByRole('region', { name: /^Berikutnya/ })).toBeNull()
  })
  it('hari tanpa kegiatan juga menampilkan jadwal berikutnya', async () => {
    await server.query("delete from public.services where service_date = '2026-12-27' and start_time < '15:00'")
    await server.query("update public.services set service_date = '2026-12-31' where service_date = '2026-12-27'")
    await server.openAs('pembina', '/')
    const next = await screen.findByRole('region', { name: 'Berikutnya, Kamis, 31 Desember 2026' })
    expect(next).toHaveTextContent(isArcadia ? '15.00Menara Doa' : /1[568]\.\d\dIbadah Reguler/)
    expect(next).not.toHaveTextContent('anak')
  })
  it('kegiatan yang sudah selesai dilipat selama masih ada yang buka atau menyusul', async () => {
    await server.setClock(isArcadia ? '16:45' : '14:00')
    const user = await server.openAs('pembina', '/')
    const fold = await screen.findByRole('button', { name: /^\d Kegiatan Selesai/ })
    const count = Number(fold.textContent![0])
    expect(count).toBeGreaterThan(1)
    const rest = screen.getAllByRole('heading', { level: 3 }).length
    expect(rest).toBe((isArcadia ? 3 : 6) - count)
    await user.click(fold)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(rest + count)
    expect(fold).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('Tombol Absen', () => {
  it('langsung masuk kalau hanya satu kegiatan buka, bertanya kalau lebih', async () => {
    await server.openAs('pembina', '/absen')
    expect(await heading(isArcadia ? 'Ibadah Anak Pagi' : 'Absen untuk Kegiatan Apa?')).toBeInTheDocument()
  })
})

describe('Layar Absen', () => {
  it('AB-6 tab Scan hanya ada di MDL', async () => {
    await openLive()
    await screen.findByRole('tab', { name: 'Cari Nama' })
    expect(screen.queryAllByRole('tab', { name: 'Scan' })).toHaveLength(isArcadia ? 0 : 1)
  })

  it('AB-4 menyentuh nama langsung mencatat, menyentuh lagi meminta konfirmasi batal', async () => {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama atau ID anak' }), 'dominic')
    const row = () => screen.getByRole('button', { name: /^Dominic Suryanto/ })
    expect(await button(/^Dominic Suryanto/)).toHaveAttribute('aria-pressed', 'false')
    await user.click(row())
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'true'))
    expect(announced()).toContain('Dominic SuryantoHadir pukul 09.20')

    await new Promise((resolve) => setTimeout(resolve, 550))
    await user.click(row())
    const dialog = screen.getByRole('dialog', { name: 'Batalkan Absen Dominic?' })
    expect(within(dialog).queryAllByText(/poinnya berkurang 10/)).toHaveLength(isArcadia ? 1 : 0)
    await user.click(within(dialog).getByRole('button', { name: 'Batalkan absen' }))
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'false'))
  })

  it('dua sentuhan cepat hanya mengirim satu absen', async () => {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    const row = await button(/^Dominic Suryanto/)
    await user.dblClick(row)
    await waitFor(() => expect(row).toHaveAttribute('aria-pressed', 'true'))
    expect(server.calls.filter((call) => call.includes('record_attendance'))).toHaveLength(1)
    expect(announced()).toContain('Hadir pukul 09.20')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('AB-2 anak yang sudah dicatat petugas lain dilaporkan dengan jamnya', async () => {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    const row = await button(/^Dominic Suryanto/)
    await server.query("insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, 'HVSA-3318', 'Manual', '2026-12-27 09:05+07')", [
      await server.serviceId(LIVE),
    ])
    await user.click(row)
    expect(await screen.findByText('Sudah absen pukul 09.05')).toBeInTheDocument()
    expect(row).toHaveAttribute('aria-pressed', 'true')
  })

  it.skipIf(isArcadia)('AB-2 dan AB-5 scan langsung tercatat, kartu yang sama ditolak, bisa dibatalkan', async () => {
    const user = await openLive()
    expect(await screen.findByText(/, 2 anak hadir/)).toBeInTheDocument()
    await waitFor(() => expect(server.calls.some((call) => call.includes('"kids"'))).toBe(true))
    await user.click(screen.getByRole('button', { name: 'Kartu anak' }))
    expect(await screen.findByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(await button('Batalkan'))
    expect(await screen.findByText(/, 2 anak hadir/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Kartu anak' }))
    expect(await screen.findByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kartu yang sama' }))
    expect(await screen.findByText('Sudah absen pukul 09.20')).toBeInTheDocument()
    expect(screen.getByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'QR asing' }))
    expect(await screen.findByText('Bukan kartu anak')).toBeInTheDocument()
    expect(screen.getByText(/, 3 anak hadir/)).toBeInTheDocument()
  })

  it('AB-1 kegiatan yang belum buka tidak bisa diabsen', async () => {
    await server.openAs('pembina', `/absen/${await server.serviceId(isArcadia ? 'Ibadah Anak Sore' : 'Ibadah Reguler V')}`)
    expect(await screen.findByText(`Absen dibuka pukul ${isArcadia ? '16.30' : '16.00'}.`)).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })
  it('AB-9 setelah ditutup, absen yang salah masih bisa dibatalkan', async () => {
    await server.setClock('12:00')
    const user = await openLive()
    expect(await screen.findByText(isArcadia ? /^Absen ditutup pukul 10.45/ : /^Absen ditutup pukul 11.15/)).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /^Batalkan absen/ })[0]!)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan absen' }))
    expect(await screen.findByText(isArcadia ? /, 3 anak hadir/ : /, 1 anak hadir/)).toBeInTheDocument()
  })
  it.runIf(isArcadia)('PR-4 absen di periode yang sudah ditutup hanya bisa dilihat', async () => {
    await server.openAs('superadmin', `/absen/${await server.serviceId(MAIN, '2025-11-09')}`)
    expect(await screen.findByText(/^Periode 2025-26 sudah ditutup/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Batalkan absen/ })).not.toBeInTheDocument()
  })
})
