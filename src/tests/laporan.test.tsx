import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { strFromU8, unzipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
/** Ibadah rutin pertama di cabang ini. */
const FIRST = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler I'
const NOW = isArcadia ? '2026-27' : '2026'
const BEFORE = isArcadia ? '2025-26' : '2025'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const read = (blob: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.readAsArrayBuffer(blob)
  })
const shown = (value: number) => (Math.round(value * 10) / 10).toLocaleString('id-ID')
const region = (name: string) => screen.findByRole('region', { name })
const numbers = async () => Object.fromEntries(
  (await screen.findAllByRole('term')).map((term) => [term.textContent, term.nextElementSibling!.textContent]),
)
const show = (user: ReturnType<typeof userEvent.setup>, part: string) => user.click(within(screen.getByRole('group', { name: 'Pilih rekap' })).getByRole('button', { name: part }))
const headings = (section: HTMLElement) => within(section).queryAllByRole('heading', { level: 3 }).map((item) => item.textContent)
const KID_TITLES = ['Anak Hadir per Minggu', ...(isArcadia ? [] : ['Perlu Perhatian', 'Cara Absen']), 'Rentang Kehadiran', 'Anak Paling Sering Hadir', 'Umur Anak', 'Kelompok Umur', isArcadia ? 'Grup' : 'Kelengkapan Data', 'Anak Baru per Bulan']
const SERVICE_TITLES = ['Rata-Rata Hadir per Ibadah', 'Total Kehadiran per Ibadah', 'Tren Setiap Ibadah']
/** Judul setiap bagian, dalam urutan yang sama di PDF dan Excel. */
const SECTIONS = [
  ...KID_TITLES,
  ...SERVICE_TITLES,
  ...(isArcadia
    ? ['Poin per Kategori', 'Rata-Rata Poin per Grup', 'Penilaian GEMAR']
    : [
        'Status Laporan', 'Rincian Laporan Ibadah', 'Kakak Paling Sering Melayani', 'Kakak per Tugas', 'Rentang Melayani', 'Kartu Diambil', 'Kartu Dicetak', 'Kartu per Batch', 'Uang Cetak Ulang per Batch',
      ]),
]
/** LP-5: hanya ada di layar dan Excel. */
const KID_NAMES = 'Anak Paling Sering Hadir'
const bars = (section: HTMLElement) => within(section).getAllByRole('listitem').map((item) => item.textContent)

describe('Rekap', () => {
  it('LP-1 dan LP-2 angkanya sama dengan isi database, tanpa tanggal yang absennya masih dibuka', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const [expected] = await server.query<{ kids: number; services: number; attendance: number; average: string; fresh: number; registered: number }>(`
      with s as (select * from public.services where scope = $1 and service_date < '2026-12-27'),
        d as (select s.service_date, count(distinct a.kid_id) as n from s left join public.attendance a on a.service_id = s.id group by 1)
      select (select count(distinct a.kid_id)::int from public.attendance a join s on s.id = a.service_id) as kids,
        (select count(*)::int from s) as services, (select count(*)::int from public.attendance a join s on s.id = a.service_id) as attendance, (select round(avg(n), 1)::float8 from d) as average,
        (select count(*)::int from public.kids where created_at >= '2026-10-01') as fresh, (select count(*)::int from public.kids) as registered`, [NOW])
    await region('Anak')
    const note = `${expected!.services} kegiatan selesai dalam 12 minggu, sampai 20 Desember 2026`
    expect(await numbers()).toEqual({
      'Rata-rata hadir per hari': String(expected!.average).replace('.', ','),
      'Anak terdaftar': String(expected!.registered),
      'Anak pernah hadir': String(expected!.kids),
      'Rata-rata kali hadir per anak': shown(expected!.attendance / expected!.kids),
      'Anak baru': String(expected!.fresh),
    })
    expect(screen.getByText(note)).toBeInTheDocument()
    expect(bars(await region('Anak Baru per Bulan'))).toEqual(['2OktOktober', '2NovNovember', '2DesDesember'])
    await show(user, 'Ibadah')
    await region('Semua Ibadah')
    expect(await numbers()).toEqual({
      'Rata-rata hadir per ibadah': shown(expected!.attendance / expected!.services),
      'Kegiatan selesai': String(expected!.services),
      'Total kehadiran': expected!.attendance.toLocaleString('id-ID'),
    })
    expect(screen.getByText(note)).toBeInTheDocument()
  })
  it('setiap hal yang dilihat hanya berisi bagiannya sendiri', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    await region('Anak')
    const subjects = within(screen.getByRole('group', { name: 'Pilih rekap' })).getAllByRole('button')
    expect(subjects.map((item) => item.textContent)).toEqual(['Anak', 'Ibadah', ...(isArcadia ? ['Poin'] : ['Kakak Pembina', 'Kartu Anak'])])
    expect(subjects[0]).toHaveAttribute('aria-pressed', 'true')
    expect(headings(await region('Anak'))).toEqual(KID_TITLES)
    expect(screen.queryByRole('group', { name: 'Pilih rekap ibadah' })).toBeNull()

    await show(user, 'Ibadah')
    expect(headings(await region('Semua Ibadah'))).toEqual(SERVICE_TITLES)
    expect(within(screen.getByRole('group', { name: 'Pilih rekap ibadah' })).getAllByRole('button').map((item) => item.textContent)).toEqual(['Semua Ibadah', 'Per Ibadah', 'Ibadah Khusus', ...(isArcadia ? [] : ['Laporan Ibadah'])])

    if (isArcadia) return

    await show(user, 'Kakak Pembina')
    expect(headings(await region('Kakak Pembina'))).toEqual(['Kakak Paling Sering Melayani', 'Kakak per Tugas', 'Rentang Melayani'])
    await show(user, 'Kartu Anak')
    expect(headings(await region('Kartu Anak'))).toEqual(['Kartu Diambil', 'Kartu Dicetak', 'Kartu per Batch', 'Uang Cetak Ulang per Batch'])
    // Keadaan hari ini, jadi tidak ada pilihan bulannya.
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
  })
  it('LP-13 setiap garis tren menyebut naik atau turun berapa persen', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const weeks = (await region('Anak Hadir per Minggu')).textContent!
    const [, way, percent] = weeks.match(/(Naik|Turun) (\d+)%/)!
    const [from, to] = weeks.match(/Garis tren dari ([\d,]+) ke ([\d,]+) anak/)!.slice(1).map((value) => Number(value.replace(',', '.'))) as [number, number]
    expect(way).toBe(to > from ? 'Naik' : 'Turun')
    expect(Math.abs((Math.abs(to - from) / from) * 100 - Number(percent))).toBeLessThan(2)
    // Satu angka untuk setiap ibadah.
    await show(user, 'Ibadah')
    for (const service of within(await region('Tren Setiap Ibadah')).getAllByRole('listitem')) expect(service).toHaveTextContent(/(Naik|Turun) (\d+%|dari [\d,]+)|Tetap/)
  })
  it('bentuk grafik bisa diganti, dan pilihannya diingat di perangkat itu', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const weeks = within(await region('Anak Hadir per Minggu'))
    await user.click(weeks.getByRole('button', { name: 'Angka' }))
    expect(weeks.getAllByRole('row')).toHaveLength(13)
    await show(user, 'Ibadah')
    const services = within(await region('Rata-Rata Hadir per Ibadah'))
    await user.click(services.getByRole('button', { name: 'Angka' }))
    expect(services.getAllByRole('columnheader').map((item) => item.textContent)).toEqual(['Ibadah', 'Kali diadakan', 'Total kehadiran', 'Rata-rata hadir'])
    // Rata-rata bukan bagian dari satu jumlah, jadi tidak bisa digambar sebagai lingkaran.
    expect(services.queryByRole('button', { name: 'Lingkaran' })).toBeNull()
    await server.openAs('superadmin', '/rekap')
    expect(within(await region('Anak Hadir per Minggu')).getAllByRole('row')).toHaveLength(13)
  })
  it('bagiannya bisa disembunyikan, diurutkan, dan dikembalikan', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    await region('Anak')
    const titles = () => headings(screen.getByRole('region', { name: 'Anak' }))
    const first = KID_TITLES
    expect(titles()).toEqual(first)
    await user.click(screen.getByRole('button', { name: 'Atur Tampilan' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Atur Tampilan' }))
    await user.click(sheet.getByRole('button', { name: 'Naikkan Anak Baru per Bulan' }))
    await user.click(sheet.getByRole('switch', { name: 'Anak Hadir per Minggu' }))
    await user.click(sheet.getByRole('switch', { name: 'Angka Utama' }))
    const at = first.indexOf('Anak Baru per Bulan')
    expect(titles()).toEqual([...first.slice(1, at - 1), 'Anak Baru per Bulan', first[at - 1], ...first.slice(at + 1)])
    expect(screen.queryAllByRole('term')).toEqual([])
    await user.click(sheet.getByRole('button', { name: 'Kembalikan ke Awal' }))
    expect(titles()).toEqual(first)
    expect(sheet.queryByRole('button', { name: 'Kembalikan ke Awal' })).toBeNull()
  })
  it('dari grafik ibadah bisa langsung membuka rekap satu ibadah', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=semua')
    await user.click(within(await region('Rata-Rata Hadir per Ibadah')).getByRole('button', { name: new RegExp(`^${FIRST}`) }))
    expect(screen.getByRole('button', { name: 'Per Ibadah' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(await screen.findByRole('group', { name: 'Pilih ibadah' })).getByRole('button', { name: FIRST })).toHaveAttribute('aria-pressed', 'true')
    const [expected] = await server.query<{ held: number; attendance: number; kids: number; age: number }>(`
      with a as (select a.kid_id, s.id from public.services s join public.attendance a on a.service_id = s.id where s.scope = $1 and s.name = $2 and s.service_date < '2026-12-27')
      select (select count(*)::int from public.services where scope = $1 and name = $2 and service_date < '2026-12-27') as held, count(*)::int as attendance, count(distinct kid_id)::int as kids,
        (select avg(extract(year from age(date '2026-12-27', birth_date)))::float8 from public.kids where id in (select kid_id from a)) as age from a`, [NOW, FIRST])
    await region(FIRST)
    expect(await numbers()).toEqual({
      'Rata-rata hadir': shown(expected!.attendance / expected!.held),
      'Total kehadiran': String(expected!.attendance),
      'Anak pernah hadir': String(expected!.kids),
      'Rata-rata umur': `${shown(expected!.age)} tahun`,
      'Rata-rata kali hadir per anak': shown(expected!.attendance / expected!.kids),
    })
    expect(within(screen.getByRole('region', { name: FIRST })).getAllByRole('heading', { level: 3 }).map((item) => item.textContent)).toEqual(
      ['Anak Hadir per Tanggal', 'Umur Anak yang Hadir', 'Anak Paling Sering Hadir', ...(isArcadia ? [] : ['Kakak Paling Sering Melayani']), 'Rentang Kehadiran', ...(isArcadia ? [] : ['Cara Absen'])],
    )
    // Nama kegiatannya sudah dipilih lewat gambarnya, jadi tidak ada lagi di Filter.
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    expect(within(screen.getByRole('dialog', { name: 'Filter' })).queryByRole('heading', { name: 'Ibadah' })).toBeNull()
  })
  it('LP-9 rentang kehadiran membuka daftar anaknya, dan rentangnya bisa diubah', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const counts = await server.query<{ name: string; n: number }>(`
      select k.name, (select count(*)::int from public.attendance a join public.services s on s.id = a.service_id where a.kid_id = k.id and s.scope = $1 and s.service_date < '2026-12-27') as n
      from public.kids k where k.created_at < '2026-12-21'`, [NOW])
    const between = (from: number, to: number) => counts.filter(({ n }) => n >= from && n <= to)
    const ranges = await region('Rentang Kehadiran')
    const total = bars(ranges).map((row) => Number(/\d+$/.exec(row!)![0]))
    expect(total.reduce((sum, n) => sum + n)).toBe(counts.length)
    await user.click(within(ranges).getByRole('button', { name: /^0 kali/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Anak Menurut Kali Hadir' }))
    const names = () => sheet.queryAllByRole('link').map((link) => link.querySelector('.font-bold.line-clamp-2')!.textContent)
    expect(names().sort()).toEqual(between(0, 0).map((kid) => kid.name).sort())
    await user.clear(sheet.getByLabelText('Paling Sedikit'))
    await user.type(sheet.getByLabelText('Paling Sedikit'), '5')
    await user.clear(sheet.getByLabelText('Paling Banyak'))
    await user.type(sheet.getByLabelText('Paling Banyak'), '10')
    await waitFor(() => expect(names().sort()).toEqual(between(5, 10).map((kid) => kid.name).sort()))
    // Setelah membuka satu anak lalu kembali, daftarnya masih sama.
    const [kid] = names()
    await user.click(sheet.getAllByRole('link')[0]!)
    expect(await heading(kid!)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(await screen.findByRole('dialog', { name: 'Anak Menurut Kali Hadir' })).toHaveTextContent(kid!)
    expect(screen.getByLabelText('Paling Sedikit')).toHaveValue('5')
  })
  it('tiga teratas mendapat medali, dan yang sama banyak berperingkat sama', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const times = (await server.query<{ n: number }>(`
      select count(*)::int as n from public.attendance a join public.services s on s.id = a.service_id
      where s.scope = $1 and s.service_date < '2026-12-27' group by a.kid_id order by 1 desc`, [NOW])).map(({ n }) => n)
    const places = times.map((n) => 1 + times.filter((other) => other > n).length)
    const shownIn = (links: HTMLElement[]) => links.map((link) => [Number(/^Peringkat (\d+) /.exec(link.textContent!)?.[1]), /medal-\d/.exec(link.innerHTML)?.[0]])
    const expected = places.map((place) => [place, place <= 3 ? `medal-${place}` : undefined])
    const section = within(await region(KID_NAMES))
    expect(shownIn(section.getAllByRole('link'))).toEqual(expected.slice(0, 10))
    await user.click(section.getByRole('button', { name: /^Lihat Semua/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Anak Menurut Kali Hadir' }))
    expect(shownIn(sheet.getAllByRole('link'))).toEqual(expected)
    // Mencari satu nama tidak menaikkan peringkatnya.
    const last = sheet.getAllByRole('link').at(-1)!
    const name = last.querySelector('.font-bold.line-clamp-2')!.textContent!
    await user.type(sheet.getByRole('searchbox'), name)
    await waitFor(() => expect(sheet.getAllByRole('link').length).toBeLessThan(expected.length))
    expect(shownIn(sheet.getAllByRole('link'))).toContainEqual(expected.at(-1))
  })
  it('AN-9 anak yang dihapus tetap terhitung dan bernama, tanpa tautan ke profil', async () => {
    const [top] = await server.query<{ id: string; name: string; n: number }>(`
      select k.id, k.name, count(*)::int as n from public.attendance a join public.services s on s.id = a.service_id join public.kids k on k.id = a.kid_id
      where s.scope = $1 and s.service_date < '2026-12-27' group by k.id order by n desc, lower(k.name) limit 1`, [NOW])
    await server.openAs('superadmin', '/rekap')
    await region(KID_NAMES)
    const before = await numbers()
    await server.query('delete from public.kids where id = $1', [top!.id])
    const user = await server.openAs('superadmin', '/rekap')
    const section = await region(KID_NAMES)
    const row = within(section).getAllByRole('listitem').find((item) => item.textContent!.includes(top!.name))!
    expect(row).toHaveTextContent(new RegExp(`Data anak sudah dihapus${top!.n} kali$`))
    expect(within(row).queryByRole('link')).toBeNull()
    const after = await numbers()
    for (const name of ['Rata-rata hadir per hari', 'Anak pernah hadir', 'Rata-rata kali hadir per anak']) expect(after[name], name).toBe(before[name])
    await user.click(within(section).getByRole('button', { name: /^Lihat Semua/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Anak Menurut Kali Hadir' }))
    expect(sheet.getAllByRole('listitem').find((item) => item.textContent!.includes(top!.name))).toHaveTextContent('Data anak sudah dihapus')
    expect(sheet.queryByRole('link', { name: new RegExp(top!.name) })).toBeNull()
  })
  it('LP-8 ibadah khusus punya rekapnya sendiri', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=khusus')
    expect(await heading(/^Belum ada ibadah khusus yang selesai di /)).toBeInTheDocument()
    await server.query(`
      with s as (insert into public.services (name, service_date, start_time) values ('Ibadah Paskah I', '2026-11-14', '09:00'), ('Ibadah Paskah II', '2026-11-14', '11:00') returning id, name)
      insert into public.attendance (service_id, kid_id, method, attended_at)
      select s.id, k.id, 'Manual', '2026-11-14 09:00+07' from s join lateral (select id from public.kids where created_at < '2026-11-01' order by id limit case when s.name = 'Ibadah Paskah I' then 3 else 5 end) k on true`)
    await server.openAs('superadmin', '/rekap?bagian=semua')
    // Di Semua Ibadah keduanya menjadi satu baris, supaya ibadah rutin tetap mudah dibandingkan.
    const totals = await region('Total Kehadiran per Ibadah')
    expect(bars(totals).at(-1)).toBe('Ibadah khusus2 kali diadakan8')
    await user.click(within(totals).getByRole('button', { name: /^Ibadah khusus/ }))
    await region('Ibadah Khusus')
    expect(await numbers()).toMatchObject({ 'Rata-rata hadir per ibadah': '4', 'Ibadah khusus selesai': '2', 'Total kehadiran': '8', 'Anak pernah hadir': '5' })
    const list = await region('Kehadiran per Ibadah Khusus')
    expect(bars(list)).toEqual(['Ibadah Paskah I14 November 20263', 'Ibadah Paskah II14 November 20265'])
    await user.click(within(list).getByRole('button', { name: 'Lihat Ibadah Paskah II saja' }))
    await waitFor(async () => expect(bars(await region('Kehadiran per Ibadah Khusus'))).toEqual(['Ibadah Paskah II14 November 20265']))
  })
  it.skipIf(isArcadia)('LP-17 Ibadah Reguler IV dihitung mulai 31 Mei 2026, dan itu tertulis di Rekap', async () => {
    const IV = 'Ibadah Reguler IV'
    for (const [day, name, time] of [['2026-04-19', IV, '13:30'], ['2026-05-10', IV, '13:30'], ['2026-05-10', 'Ibadah Reguler V', '17:00'], ['2026-05-31', IV, '13:30'], ['2026-06-07', IV, '13:30'], ['2026-06-14', IV, '13:30'], ['2026-06-21', IV, '13:30']])
      await server.query(`with s as (insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id)
        insert into public.attendance (service_id, kid_id, method, attended_at) select s.id, k.id, 'Manual', ($2 || ' ' || $3)::timestamp at time zone 'Asia/Jakarta' from s, (select id from public.kids order by id limit 3) k`, [name, day, time])
    const [real] = await server.query<{ held: number }>(`select count(*)::int as held from public.services where name = $1 and service_date between '2026-05-31' and '2026-12-26'`, [IV])
    await server.openAs('superadmin', `/rekap?bagian=ibadah&ibadah=${encodeURIComponent(IV)}`)
    expect(await region(IV)).toHaveTextContent(`Diadakan ${real!.held} kali`)
    expect(await region('Anak Hadir per Tanggal')).toHaveTextContent('Pukul 13.30, mulai 31 Mei 2026')
    await server.openAs('superadmin', `/rekap?bagian=ibadah&ibadah=${encodeURIComponent(IV)}&tanggal=2026-05-01..2026-05-30`)
    expect(await screen.findByText('Ibadah Reguler IV dihitung mulai 31 Mei 2026.')).toBeInTheDocument()
    await server.openAs('superadmin', '/rekap?bagian=semua')
    expect(await screen.findByText(/\. Ibadah Reguler IV dihitung mulai 31 Mei 2026\. Kehadiran sebelumnya tetap masuk total kehadiran\.$/)).toBeInTheDocument()
  })
  it.skipIf(isArcadia)('LP-16 ibadah yang kehadirannya tidak lengkap tidak menurunkan rata-rata, dan tanggalnya disebut', async () => {
    const marked = await server.serviceId(FIRST, '2026-12-13')
    await server.query('delete from public.attendance where service_id = $1', [marked])
    await server.query('update public.services set attendance_incomplete = true where id = $1', [marked])
    const [real] = await server.query<{ average: number }>(
      `select avg(n)::float as average from (select (select count(*) from public.attendance a where a.service_id = s.id) as n from public.services s
       where s.name = $1 and s.scope = '2026' and s.service_date < '2026-12-27' and s.id <> $2) t`, [FIRST, marked])
    await server.openAs('superadmin', `/rekap?bagian=ibadah&ibadah=${encodeURIComponent(FIRST)}`)
    const section = await region(FIRST)
    expect(section).toHaveTextContent('Kehadiran 13 Des tidak lengkap, jadi tidak dihitung di rata-rata dan grafik.')
    expect(await numbers()).toMatchObject({ 'Rata-rata hadir': shown(real!.average) })
  })
  it.skipIf(isArcadia)('LP-11 kakak yang paling sering melayani, dengan daftar lengkap yang bisa dicari menurut tugas', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=ibadah&ibadah=Ibadah%20Reguler%20I')
    const [top] = await server.query<{ name: string; times: number }>(`
      select h.name, count(distinct s.id)::int as times from public.services s join public.roster_blocks b on b.name = s.name and not b.removed join public.roster_rows r on r.block_id = b.id
        join public.roster_entries e on e.row_id = r.id and e.day = s.service_date join public.helpers h on h.id = e.helper_id
      where s.name = 'Ibadah Reguler I' and s.service_date < '2026-12-27' group by h.name order by 2 desc, lower(h.name) limit 1`)
    const section = await region('Kakak Paling Sering Melayani')
    expect(within(section).getAllByRole('link')[0]).toHaveTextContent(new RegExp(`${top!.name}.*${top!.times} kali$`))
    const all = within(section).queryByRole('button', { name: /^Lihat Semua \d+ Kakak$/ })
    if (!all) return
    await user.click(all)
    expect(await screen.findByRole('dialog', { name: 'Kakak Menurut Kali Melayani' })).toHaveTextContent(top!.name)
  })
  it.skipIf(isArcadia)('LP-14 Kakak Pembina menghitung semua ibadah, dan yang belum melayani ikut disebut', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=pembina')
    const helpers = await server.query<{ name: string; active: boolean; times: number }>(`
      select h.name, h.active, (select count(distinct s.id)::int from public.services s join public.roster_blocks b on b.name = s.name and not b.removed join public.roster_rows r on r.block_id = b.id
        join public.roster_entries e on e.row_id = r.id and e.day = s.service_date where e.helper_id = h.id and s.scope = '2026' and s.service_date < '2026-12-27') as times
      from public.helpers h`)
    const served = helpers.filter((helper) => helper.times > 0)
    const idle = helpers.filter((helper) => helper.active && helper.times === 0)
    await region('Kakak Pembina')
    expect(await numbers()).toEqual({
      'Kakak yang melayani': String(served.length),
      'Rata-rata kali melayani per kakak': shown(served.reduce((sum, helper) => sum + helper.times, 0) / served.length),
      'Kakak belum melayani': String(idle.length),
    })
    expect(screen.getByText('Dari jadwal yang sudah terbit dan laporan yang ditandatangani, sampai 20 Desember 2026')).toBeInTheDocument()
    const ranges = await region('Rentang Melayani')
    expect(bars(ranges)[0]).toMatch(new RegExp(`^0 kali.*%${idle.length}$`))
    if (idle.length === 0) return
    await user.click(within(ranges).getByRole('button', { name: /^0 kali/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Kakak Menurut Kali Melayani' }))
    expect(sheet.getAllByRole('link').map((link) => link.querySelector('.font-bold.line-clamp-2')!.textContent).sort()).toEqual(idle.map((helper) => helper.name).sort())
  })
  it.skipIf(isArcadia)('LP-14 tanpa jadwal yang terbit, dijelaskan kenapa kosong', async () => {
    await server.query('delete from public.roster_entries')
    await server.openAs('superadmin', '/rekap?bagian=pembina')
    expect(await heading('Belum ada kakak yang tercatat melayani')).toBeInTheDocument()
  })
  it.skipIf(isArcadia)('Kartu Anak: isi setiap batch dan uang cetak ulangnya sama dengan database', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=kartu')
    const [kids] = await server.query<{ printed: number; waiting: number }>('select count(*) filter (where card_printed)::int as printed, count(*) filter (where card_printed and not card_delivered)::int as waiting from public.kids')
    await region('Kartu Anak')
    const stats = await numbers()
    expect(stats).toMatchObject({ 'Kartu belum diambil': String(kids!.waiting), 'Kartu sudah dicetak': String(kids!.printed) })
    expect(Object.keys(stats).at(-1)).toMatch(/^Kartu masuk Batch \d+$/)
    const batches = await server.query<{ number: number; kids: number; waiting: number }>(`
      select b.number, count(*)::int as kids, count(*) filter (where k.card_printed and not k.card_delivered)::int as waiting
      from public.card_batches b join public.card_prints p on p.batch_id = b.id join public.kids k on k.id = p.kid_id group by 1 order by 1 desc`)
    const rows = await region('Kartu per Batch')
    expect(bars(rows)).toEqual(batches.map((batch) => `Batch ${batch.number}${batch.waiting > 0 ? `${batch.waiting} belum diambil` : 'Semua sudah diambil'}${batch.kids}`))
    const [{ fee }] = (await server.query<{ fee: number }>("select coalesce(sum(fee), 0)::int as fee from public.card_payments where cancelled_at is null")) as [{ fee: number }]
    const money = bars(await region('Uang Cetak Ulang per Batch')).map((row) => Number(/Rp([\d.]+)$/.exec(row!)![1]!.replaceAll('.', '')))
    expect(money.reduce((sum, n) => sum + n)).toBe(fee)
    // FU-1: daftarnya bisa dipilih per batch.
    await user.click(within(await region('Kartu Diambil')).getByRole('button', { name: /^Belum diambil/ }))
    expect(await screen.findByRole('dialog', { name: 'Kartu Belum Diambil' })).toBeInTheDocument()
  })
  it('memilih bulan mengubah kehadiran, sedangkan jumlah anak terdaftar tetap', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const about = async () => (await Promise.all(['Umur Anak', 'Kelompok Umur'].map(async (name) => within(await region(name)).getAllByRole('listitem').map((item) => item.textContent)))).flat()
    const [everyone, registered] = [await about(), (await numbers())['Anak terdaftar']]
    expect(await region('Kelompok Umur')).not.toHaveTextContent('Semua anak terdaftar')
    await choose(user, 'Bulan', isArcadia ? 'November 2026' : 'November')
    expect(await screen.findByText(/^5 kegiatan selesai dalam \d minggu, sampai \d+ November 2026$/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Anak Baru per Bulan' })).not.toBeInTheDocument()
    // FU-3: Perlu Perhatian tetap dihitung sepanjang tahun, dan itu ditulis.
    if (!isArcadia) expect(await region('Perlu Perhatian')).toHaveTextContent('Sepanjang tahun 2026')
    // Datanya tetap semua anak, dan itu juga ditulis.
    expect(await region('Kelompok Umur')).toHaveTextContent('Semua anak terdaftar')
    expect(await about()).toEqual(everyone)
    expect((await numbers())['Anak terdaftar']).toBe(registered)
    // Bulan itu tidak ada di periode lain, jadi pilihannya kembali ke semua bulan.
    await choose(user, isArcadia ? 'Pilih Periode' : 'Pilih Tahun', BEFORE)
    expect(await screen.findByText(/^2 kegiatan selesai dalam /)).toBeInTheDocument()
  })
  it('grafik mingguan bisa dibaca dengan keyboard', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const weeks = within(await region('Anak Hadir per Minggu'))
    await user.click(weeks.getByRole('button', { name: 'Angka' }))
    const rows = weeks.getAllByRole('row').map((row) => within(row).queryAllByRole('cell').map((cell) => cell.textContent))
    await user.click(weeks.getByRole('button', { name: 'Garis' }))
    const chart = weeks.getByRole('group', { name: 'Anak Hadir per Minggu' })
    fireEvent.focus(chart)
    expect(chart).toHaveTextContent(`${rows.at(-1)![1]} anak${rows.at(-1)![0]}`)
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(chart).toHaveTextContent(`${rows.at(-2)![1]} anak${rows.at(-2)![0]}`)
  })
  it('sebaran anak mengikuti cabang dan membuka daftar anaknya', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    const about = await region('Anak')
    const link = within(about).getByRole('link', { name: isArcadia ? /^Belum punya grup/ : /^4-6 tahun/ })
    const count = /\d+$/.exec(link.textContent!)![0]
    await user.click(link)
    expect(await screen.findByText(`${count} dari 20 anak`)).toBeInTheDocument()
  })
  it.runIf(isArcadia)('poin per kategori jumlahnya sama dengan total', async () => {
    await server.openAs('superadmin', '/rekap?bagian=poin')
    const part = await region(`Poin Periode ${NOW}`)
    const [{ total }] = (await server.query<{ total: number }>('select sum(total)::int as total from public.kid_points where period = $1', [NOW])) as [{ total: number }]
    const shown = bars(within(part).getByRole('region', { name: 'Poin per Kategori' })).map((row) => Number(/[\d.]+$/.exec(row!)![0].replace('.', '')))
    expect(shown.reduce((a, b) => a + b)).toBe(total)
    expect(await numbers()).toEqual({ 'Poin terkumpul': total.toLocaleString('id-ID') })
  })
  it('periode tanpa kegiatan yang selesai tidak menampilkan grafik kosong', async () => {
    await server.query('delete from public.services where scope = $1', [NOW])
    const user = await server.openAs('superadmin', '/rekap')
    expect(await screen.findByText(isArcadia ? 'Belum ada kegiatan yang selesai di periode 2026-27' : 'Belum ada kegiatan yang selesai di tahun 2026')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Anak Hadir per Minggu' })).not.toBeInTheDocument()
    // Data anaknya tetap ada, karena tidak bergantung pada kegiatan.
    expect(headings(await region('Anak'))).toEqual(['Umur Anak', 'Kelompok Umur', isArcadia ? 'Grup' : 'Kelengkapan Data'])
    await show(user, 'Ibadah')
    expect(await heading(isArcadia ? 'Belum ada kegiatan yang selesai di periode 2026-27' : 'Belum ada kegiatan yang selesai di tahun 2026')).toBeInTheDocument()
  })

  describe('unduhan', () => {
    const saved: { name: string; blob: Blob }[] = []
    beforeEach(() => {
      saved.length = 0
      let latest: Blob
      URL.createObjectURL = (blob) => ((latest = blob as Blob), 'blob:tes')
      URL.revokeObjectURL = () => {}
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        saved.push({ name: this.download, blob: latest })
      })
    })
    const openSheet = async () => {
      const user = await server.openAs('superadmin', '/rekap')
      const button = await screen.findByRole('button', { name: 'Unduh Rekap' })
      await waitFor(() => expect(button).toBeEnabled())
      await user.click(button)
      expect(screen.getByRole('dialog', { name: 'Unduh Rekap' })).toHaveTextContent(isArcadia ? 'Rekap lengkap: Periode 2026-27' : 'Rekap lengkap: Tahun 2026')
      return user
    }
    const download = async (kind: 'PDF' | 'Excel') => {
      const user = await openSheet()
      await user.click(screen.getByRole('button', { name: `Unduh ${kind}` }))
      await waitFor(() => expect(saved).toHaveLength(1))
      return { ...saved[0]!, bytes: await read(saved[0]!.blob) }
    }
    it('LP-1 PDF berisi angka yang sama dengan layar dan tanpa nama anak', async () => {
      const { name, bytes } = await download('PDF')
      expect(name).toBe(`Rekap BKR ${branch.name} ${NOW}.pdf`)
      const content = new TextDecoder('latin1').decode(bytes)
      expect(content.slice(0, 5)).toBe('%PDF-')
      for (const [label, value] of Object.entries(await numbers())) {
        expect(content).toContain(`(${value})`)
        expect(content).toContain(label!.split(' ')[0])
      }
      for (const title of SECTIONS) (title === KID_NAMES ? expect(content).not : expect(content)).toContain(`(${title})`)
      expect(content).not.toContain('Wiryawan')
      // LP-13: angka tren di PDF sama dengan di layar.
      const weeks = (await region('Anak Hadir per Minggu')).textContent!
      expect(content).toContain(`(${weeks.match(/(?:Naik|Turun) (\d+%)/)![1]})`)
      expect(content).toContain(weeks.match(/Garis tren dari [\d,]+ ke [\d,]+ anak/)![0])
    })
    it('LP-3 Excel berisi setiap bagian laporan dan kehadiran per anak', async () => {
      const { name, bytes } = await download('Excel')
      expect(name).toBe(`Rekap BKR ${branch.name} ${NOW}.xlsx`)
      const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([path, data]) => [path, strFromU8(data)]))
      const sheets = [...files['xl/workbook.xml']!.matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((match) => match[1])
      expect(sheets).toEqual(['Ringkasan', ...SECTIONS, 'Kehadiran Anak'])
      const everything = Object.values(files).join('')
      expect(everything).toContain('Abigail Wiryawan')
      expect(everything).not.toMatch(/0812000|Jl\. Contoh|Ratna/)
    })
    it('LP-6 unduhan Per Ibadah hanya berisi ibadah itu', async () => {
      const user = await server.openAs('superadmin', '/rekap?bagian=ibadah')
      const button = await screen.findByRole('button', { name: 'Unduh Rekap' })
      await waitFor(() => expect(button).toBeEnabled())
      await user.click(button)
      await user.click(screen.getByRole('button', { name: 'Unduh Excel' }))
      await waitFor(() => expect(saved).toHaveLength(1))
      expect(saved[0]!.name).toBe(`Rekap BKR ${branch.name} ${NOW}, ${FIRST}.xlsx`)
      const files = unzipSync(await read(saved[0]!.blob))
      const sheets = [...strFromU8(files['xl/workbook.xml']!).matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((match) => match[1])
      expect(sheets).toContain('Anak Hadir per Tanggal')
      expect(sheets).not.toContain('Umur Anak')
      expect(sheets.at(-1)).toBe('Kehadiran Anak')
    })
    it('gagal mengambil data: alasannya tampil dan berkas tidak dibuat', async () => {
      const user = await openSheet()
      server.online = false
      await user.click(screen.getByRole('button', { name: 'Unduh Excel' }))
      expect(await screen.findByText('Tidak bisa tersambung. Periksa internet, lalu coba lagi.', {}, { timeout: 8000 })).toBeInTheDocument()
      expect(saved).toHaveLength(0)
    })
  })
})

describe.skipIf(isArcadia)('Anak yang perlu perhatian', () => {
  const PAGE = '/rekap'
  const names = () => within(screen.getByRole('dialog')).getAllByRole('link').map((link) => link.querySelector('.line-clamp-2')!.textContent)
  const panel = () => region('Perlu Perhatian')
  it('FU-1 halaman Anak menulis dua jumlahnya, dan setiap jumlah membuka daftar anaknya', async () => {
    const user = await server.openAs('superadmin', PAGE)
    const rows = () => panel().then((section) => within(section).getAllByRole('button').filter((button) => button.closest('li')))
    expect((await rows()).map((row) => row.textContent)).toEqual(['Belum pernah hadir1', 'Hadir di bawah 50%1'])
    await user.click((await rows())[0]!)
    expect(await heading('Belum Pernah Hadir')).toBeInTheDocument()
    expect(names()).toEqual(['Theo Marcellino'])
    await user.click(screen.getByRole('button', { name: 'Tutup' }))
    await user.click((await rows())[1]!)
    expect(names()).toEqual(['Kezia Gunadi'])
    expect(screen.getByRole('dialog')).toHaveTextContent('hadir 3 dari 8 hari')
    expect(screen.getByRole('dialog')).toHaveTextContent('37,5%')
  })
  it('FU-1 kartu yang belum diambil ada di Kartu Anak, dengan daftar anaknya', async () => {
    const waiting = (await server.query<{ name: string }>('select name from public.kids where card_printed and not card_delivered order by name')).map((kid) => kid.name)
    const user = await server.openAs('superadmin', '/rekap?bagian=kartu')
    await user.click(within(await region('Kartu Diambil')).getByRole('button', { name: /^Belum diambil/ }))
    expect(names()).toEqual(waiting)
  })
  it('hanya informasi: namanya membuka profil anak, tanpa tombol WhatsApp', async () => {
    await server.query(`update public.kids set mobile = '081234567890' where id = 'THEO-0001'`)
    await server.openAs('superadmin', `${PAGE}?daftar=belum-hadir`)
    expect(await screen.findByRole('link', { name: /^Theo Marcellino/ })).toHaveAttribute('href', '/anak/THEO-0001')
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
  })
  it('nomor HP dari daftarnya tidak tersimpan di HP', async () => {
    await server.openAs('superadmin', `${PAGE}?bagian=kartu&daftar=kartu`)
    await heading('Kartu Belum Diambil')
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/0812000/)
  })
  it('jumlah yang nol tidak bisa dibuka', async () => {
    await server.query('update public.kids set card_delivered = card_printed')
    await server.openAs('superadmin', '/rekap?bagian=kartu')
    const cards = await region('Kartu Diambil')
    expect(cards).toHaveTextContent('Belum diambil0')
    expect(within(cards).queryByRole('button', { name: /^Belum diambil/ })).toBeNull()
  })
})
