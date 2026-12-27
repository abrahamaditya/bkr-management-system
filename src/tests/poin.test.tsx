import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { addUnsent } from '../data/outbox'
import { choose, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const KID = 'KZTR-4821'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const plus = (category: string) => screen.getByRole('button', { name: `Tambah 10 poin ${category}` })
const minus = (category: string) => screen.getByRole('button', { name: `Kurangi 10 poin ${category}` })
const tile = (category: string) => Number(plus(category).closest('li')!.querySelector('.tabular-nums')!.textContent)
const total = () => Number(screen.getByText(/^Total poin/).previousElementSibling!.textContent)
const saved = async (kid = KID) =>
  (await server.query<{ hafalan: number; total: number; gemar: string | null }>(
    `select hafalan, total, gemar from public.kid_points where kid_id = $1 and period = '2026-27'`, [kid],
  ))[0]!
const sent = (name: string) => server.calls.filter((call) => call.includes(`/rpc/${name}`)).length
function pause(match: string) {
  let release = () => {}
  server.hold = { match, until: new Promise<void>((resolve) => (release = resolve)) }
  return () => act(async () => { server.hold = null; release() })
}

describe.runIf(isArcadia)('Poin di profil anak', () => {
  it('angkanya langsung berubah, dan semua sentuhan terkirim satu per satu', async () => {
    const user = await server.openAs('pembina', `/anak/${KID}`)
    await heading('Poin')
    const [before, sum] = [await saved(), total()]
    const release = pause('adjust_points')
    for (let i = 0; i < 4; i++) await user.click(plus('Hafalan'))
    await user.click(minus('Hafalan'))
    expect([tile('Hafalan'), total()]).toEqual([before.hafalan + 30, sum + 30])
    expect(sent('adjust_points')).toBe(1)

    await release()
    await waitFor(() => expect(sent('adjust_points')).toBe(5))
    await waitFor(async () => expect(await saved()).toMatchObject({ hafalan: before.hafalan + 30, total: before.total + 30 }))
    expect([tile('Hafalan'), total()]).toEqual([before.hafalan + 30, sum + 30])
  })
  it('PO-8 GEMAR bisa diganti dan dikosongkan lagi', async () => {
    const user = await server.openAs('pembina', `/anak/${KID}`)
    const choices = within(await screen.findByRole('group', { name: 'GEMAR' }))
    const chip = (name: string) => choices.getByRole('button', { name })
    const sum = total()
    expect(chip('Belum dinilai')).toHaveAttribute('aria-pressed', 'true')
    for (const [name, value, points] of [['Sangat Rajin', 'Sangat Rajin', 360], ['Tidak pernah', 'Tidak pernah', 0], ['Belum dinilai', null, 0]] as const) {
      await user.click(chip(name))
      expect(chip(name)).toHaveAttribute('aria-pressed', 'true')
      expect(total()).toBe(sum + points)
      await waitFor(async () => expect((await saved()).gemar).toBe(value))
    }
  })
  it('X-7 perubahan dari HP lain ikut terhitung', async () => {
    const user = await server.openAs('pembina', `/anak/${KID}`)
    await heading('Poin')
    const { hafalan } = await saved()
    await server.query(`update public.kid_points set hafalan = hafalan + 20 where kid_id = $1 and period = '2026-27'`, [KID])
    await user.click(plus('Hafalan'))
    await waitFor(() => expect(tile('Hafalan')).toBe(hafalan + 30))
    expect((await saved()).hafalan).toBe(hafalan + 30)
  })
  it('jawaban yang hilang tidak dikirim ulang, dan petugas diminta mengecek angkanya', async () => {
    const user = await server.openAs('pembina', `/anak/${KID}`)
    await heading('Poin')
    const { hafalan } = await saved()
    server.loseAnswer = 'adjust_points'
    await user.click(plus('Hafalan'))
    expect(await screen.findByText(/^Perubahan terakhir mungkin belum tersimpan/)).toBeInTheDocument()
    server.loseAnswer = null
    // Yang tampil adalah angka di database, dan poinnya tidak masuk dua kali.
    await waitFor(() => expect(tile('Hafalan')).toBe(hafalan + 10))
    expect([sent('adjust_points'), (await saved()).hafalan]).toEqual([1, hafalan + 10])
  })
  it('PO-10 catatan menunjukkan peran, waktu, dan sebabnya', async () => {
    const user = await server.openAs('pembina', `/anak/${KID}`)
    await heading('Poin')
    await user.click(plus('Aktivitas'))
    await waitFor(() => expect(sent('kid_detail')).toBeGreaterThan(1))
    await user.click(screen.getByText('Lihat perubahan poin'))
    const entry = async (title: string) => (await screen.findByText(title)).closest('li')!
    expect(await entry('Aktivitas bertambah 10')).toHaveTextContent('Kak Aurel, 27 Desember 2026 pukul 09.20')
    expect(await entry('Kehadiran berkurang 10')).toHaveTextContent('Absen Ibadah Anak Pagi dibatalkanKak Aurel, 20 Desember 2026 pukul 09.31')
  })
})

describe.runIf(isArcadia)('Peringkat', () => {
  const places = () => screen.getAllByText(/^Peringkat \d+$/).map((label) => Number(label.textContent!.slice(10)))
  it('urut dari poin tertinggi, bisa per grup dan per periode', async () => {
    const top = await server.query<{ name: string; total: number }>(
      `select k.name, p.total from public.kid_points p join public.kids k on k.id = p.kid_id where period = '2026-27' and total > 0 order by total desc, name limit 3`,
    )
    const user = await server.openAs('pembina', '/laporan')
    await user.click(await screen.findByRole('link', { name: 'Peringkat' }))
    const podium = await screen.findByRole('region', { name: 'Tiga teratas' })
    expect(within(podium).getAllByRole('link').map((link) => link.textContent)).toEqual(
      top.map((kid) => expect.stringContaining(`${kid.name}${kid.total} poin`)),
    )
    expect(places().slice(0, 3)).toEqual([1, 2, 3])

    await user.click(screen.getByRole('button', { name: 'Joyful' }))
    const joyful = await server.query("select 1 from public.kids where group_name = 'Joyful'")
    await waitFor(() => expect(places()).toHaveLength(joyful.length))

    await choose(user, 'Pilih periode', '2025-26')
    expect(await screen.findByRole('region', { name: 'Tiga teratas' })).toHaveTextContent('20 poin')
  })
})

describe.runIf(isArcadia)('Tutup periode', () => {
  const PATH = '/tutup-periode'
  const submit = () => screen.getByRole('button', { name: 'Tutup periode' })
  const field = () => screen.findByRole('textbox', { name: 'Ketik 2026-27 untuk melanjutkan' })

  it('AK-6 pembina tidak melihat menunya dan tidak bisa membuka layarnya', async () => {
    await server.openAs('pembina', PATH)
    await heading('Menu')
    expect(screen.queryByRole('link', { name: 'Tutup Periode' })).not.toBeInTheDocument()
    expect(sent('period_summary')).toBe(0)
  })
  it('PR-8 menunggu absen yang masih dibuka', async () => {
    const user = await server.openAs('superadmin', '/')
    await user.click(await screen.findByRole('link', { name: 'Tutup Periode' }))
    expect(await screen.findByText('Absen Ibadah Anak Pagi masih dibuka. Tutup periode setelah absennya selesai.')).toBeInTheDocument()
    expect(await field()).toBeDisabled()
    expect(submit()).toBeDisabled()
  })
  it('absen yang belum terkirim di HP ini harus dikirim dulu', async () => {
    await server.setClock('11:00')
    await server.openAs('superadmin', PATH)
    await field()
    server.hold = { match: 'record_attendance', until: new Promise(() => {}) }
    act(() => void addUnsent({ serviceId: '00000000-0000-4000-8000-00000000dead', kidId: KID, method: 'Manual', at: '2026-12-27T10:59:00+07:00' }))
    expect(await screen.findByText(/^1 absen di HP ini belum terkirim/)).toBeInTheDocument()
    expect(await field()).toBeDisabled()
    expect(submit()).toBeDisabled()
  })
  it('PR-2, PR-3, PR-9 ditutup setelah nama periodenya diketik, lalu semua layar memakai periode baru', async () => {
    await server.setClock('11:00')
    const user = await server.openAs('superadmin', PATH)
    const summary = (await screen.findByRole('heading', { name: 'Isi Periode Ini' })).closest('section')!
    const [counts] = await server.query<{ services: number; attendance: number; points: number }>(`
      select (select count(*)::int from public.services where period = '2026-27' and start_time < '15:00') services,
        (select count(*)::int from public.attendance a join public.services s on s.id = a.service_id where s.period = '2026-27') attendance,
        (select sum(total)::int from public.kid_points where period = '2026-27') points`)
    const shown = Object.fromEntries([...summary.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent]))
    expect(shown).toMatchObject({
      Kegiatan: String(counts!.services),
      Absen: String(counts!.attendance),
      'Total poin': counts!.points.toLocaleString('id-ID'),
    })
    expect(screen.getByText(/^2 kegiatan mendatang pindah ke 2027-28/)).toHaveTextContent('Menara Doa, 27 Desember 2026 pukul 15.00')

    await user.type(await field(), '2026-28')
    expect(submit()).toBeDisabled()
    await user.clear(await field())
    await user.type(await field(), '2026-27')
    await user.click(submit())
    expect(await heading('Periode 2027-28 sudah dibuka')).toBeInTheDocument()
    expect(await server.query('select name from public.periods where is_active')).toEqual([{ name: '2027-28' }])

    await user.click(screen.getByRole('link', { name: 'Lihat jadwal hari ini' }))
    await user.click((await screen.findAllByRole('link', { name: 'Daftar Anak' }))[0]!)
    expect(await screen.findByRole('combobox', { name: 'Pilih periode' })).toHaveTextContent('2027-28')
  })
  it('PR-2 periode yang sudah ditutup HP lain tidak ditutup dua kali', async () => {
    await server.setClock('11:00')
    const user = await server.openAs('superadmin', PATH)
    await user.type(await field(), '2026-27')
    await server.query(`update public.periods set is_active = false, closed_at = now() where name = '2026-27'`)
    await server.query(`insert into public.periods (name, is_active) values ('2027-28', true)`)
    await user.click(submit())
    expect(await screen.findByText('Periode ini sudah ditutup.')).toBeInTheDocument()
    expect(await server.query('select name from public.periods where is_active')).toEqual([{ name: '2027-28' }])
  })
})

describe.skipIf(isArcadia)('MDL', () => {
  it('tidak punya peringkat dan tutup periode', async () => {
    await server.openAs('superadmin', '/menu')
    await heading('Menu')
    for (const name of ['Peringkat', 'Tutup Periode']) expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    await server.openAs('superadmin', '/tutup-periode')
    await heading('Menu')
    expect(sent('period_summary')).toBe(0)
  })
})
