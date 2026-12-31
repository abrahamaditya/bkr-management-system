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
  const schedule = () => screen.findByRole('region', { name: isArcadia ? '3 Kegiatan Hari Ini' : '6 Kegiatan Hari Ini' })
  const groupsOf = (region: HTMLElement) =>
    within(region).getAllByRole('heading', { level: 3 }).map((title) => ({ title: title.textContent, box: within(title.parentElement!) }))
  it('HI-1 mengurutkan setiap kelompok dari jam paling awal, HI-2 menulis keadaannya, HI-4 memakai tanggal server', async () => {
    await server.openAs('pembina', '/')
    const groups = groupsOf(await schedule())
    expect(groups.map(({ title, box }) => [title, box.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)])).toEqual(
      isArcadia
        ? [
            ['Absen Dibuka', ['Ibadah Anak Pagi']],
            ['Belum Mulai', ['Menara Doa', 'Ibadah Anak Sore']],
          ]
        : [
            ['Absen Dibuka', ['English Service II', 'Ibadah Reguler II']],
            ['Belum Mulai', ['Ibadah Reguler III', 'Ibadah Reguler IV', 'Ibadah Reguler V']],
            ['Selesai', ['Ibadah Reguler I']],
          ],
    )
    expect(screen.getByText('Minggu, 27 Desember 2026')).toBeInTheDocument()
  })
  it('HI-2 yang belum mulai tidak bisa ditekan, yang selesai membuka daftar hadirnya', async () => {
    await server.setClock(isArcadia ? '15:00' : '09:20')
    await server.openAs('pembina', '/')
    const groups = groupsOf(await schedule())
    const box = (title: string) => groups.find((group) => group.title === title)!.box
    expect(box('Belum Mulai').queryAllByRole('link')).toHaveLength(0)
    expect(box('Belum Mulai').queryAllByRole('button')).toHaveLength(0)
    expect(box('Selesai').getByRole('link')).toHaveAttribute('href', `/absen/${await server.serviceId(MAIN)}`)
  })
  it('AB-1 hanya kegiatan yang sedang buka punya tombol Absen', async () => {
    await server.openAs('pembina', '/')
    expect(await screen.findAllByRole('link', { name: /^Absen (Ibadah|English|Menara)/ })).toHaveLength(isArcadia ? 1 : 2)
  })
  it('anak yang hadir di dua kegiatan dihitung sekali', async () => {
    await server.openAs('pembina', '/')
    const today = await screen.findByRole('region', { name: isArcadia ? '3 Kegiatan Hari Ini' : '6 Kegiatan Hari Ini' })
    // Jumlah seharian ada di samping judul. Kartu kegiatannya memuat jumlah masing-masing.
    const head = within(today).getByRole('heading', { level: 2 }).parentElement!
    expect(head).toHaveTextContent(isArcadia ? '4 anak hadir' : '5 anak hadir')
  })
  it('tanpa kegiatan, menawarkan menambah kegiatan', async () => {
    await server.query("delete from public.services where service_date = '2026-12-27'")
    await server.openAs('pembina', '/')
    expect(await heading('Tidak ada kegiatan hari ini')).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: 'Tambah Kegiatan' })) expect(link).toHaveAttribute('href', '/kegiatan/baru')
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
    expect(next).toHaveTextContent(isArcadia ? /Menara DoaAbsen dibuka \d\d\.\d\d15\.00/ : /Ibadah Reguler \w+Absen dibuka 1[568]\.\d\d1[568]\.\d\d/)
    expect(next).not.toHaveTextContent('anak')
  })
  it('kegiatan yang sudah selesai dilipat selama masih ada yang buka atau menyusul', async () => {
    await server.setClock(isArcadia ? '16:45' : '14:00')
    const user = await server.openAs('pembina', '/')
    const fold = await screen.findByRole('button', { name: /^\d Kegiatan Selesai/ })
    const count = Number(fold.textContent![0])
    expect(count).toBeGreaterThan(1)
    const region = within(await schedule())
    const rest = region.getAllByRole('heading', { level: 4 }).length
    expect(rest).toBe((isArcadia ? 3 : 6) - count)
    await user.click(fold)
    expect(region.getAllByRole('heading', { level: 4 })).toHaveLength(rest + count)
    expect(fold).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('Tombol Absen', () => {
  it('langsung masuk kalau hanya satu kegiatan buka, bertanya kalau lebih', async () => {
    await server.openAs('pembina', '/absen')
    expect(await heading(isArcadia ? 'Ibadah Anak Pagi' : 'Pilih Kegiatan')).toBeInTheDocument()
  })
})

describe('Pengingat saat absen', () => {
  /** Membuka Cari Nama lalu mengabsen anak itu. Hasilnya baris anaknya. */
  async function attend(name: string) {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    const row = await button(new RegExp(`^${name}`))
    const line = () => within(row.closest('li')!)
    expect(row.closest('li')).not.toHaveTextContent(/Data belum lengkap|Kartu belum diambil/)
    await user.click(row)
    await waitFor(() => expect(row).toHaveAttribute('aria-pressed', 'true'))
    return { user, row, line }
  }
  const kid = async (id: string) => (await server.query<Record<string, string | null>>('select mobile, address, school, father_name, mother_name, guardian_name, birth_date::text from public.kids where id = $1', [id]))[0]!

  it('AB-13 data yang belum lengkap disebut apa saja, lalu bisa langsung dilengkapi tanpa meninggalkan absen', async () => {
    const { user, row, line } = await attend('Dominic Suryanto')
    expect(line().getByText('Data belum lengkap')).toBeInTheDocument()
    expect(line().getByText('Tanyakan nomor HP.')).toBeInTheDocument()
    const before = await kid('HVSA-3318')
    await user.click(line().getByRole('button', { name: 'Lengkapi Data Dominic Suryanto' }))
    const sheet = within(screen.getByRole('dialog', { name: 'Lengkapi Data Dominic Suryanto' }))
    // Yang sudah diisi tidak ditanyakan lagi.
    expect(sheet.getAllByRole('textbox')).toEqual([sheet.getByRole('textbox', { name: 'Nomor HP' })])
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    expect(sheet.getByText('Isi salah satu dulu.')).toBeInTheDocument()
    await user.type(sheet.getByRole('textbox'), '0812-0000-9999')
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await kid('HVSA-3318')).toEqual({ ...before, mobile: '081200009999' })
    await waitFor(() => expect(line().queryByText('Data belum lengkap')).toBeNull())
    expect(row).toHaveAttribute('aria-pressed', 'true')
  })
  it('AB-13 mengisi sebagian saja boleh, dan sisanya tetap diingatkan', async () => {
    const { user, line } = await attend('Kezia Gunadi')
    expect(line().getByText('Tanyakan tanggal lahir, nama orang tua, nomor HP, alamat, dan nama sekolah.')).toBeInTheDocument()
    await user.click(line().getByRole('button', { name: /^Lengkapi Data/ }))
    const sheet = within(screen.getByRole('dialog'))
    // Tanggal yang baru sebagian diketik tidak boleh hilang diam-diam.
    await user.type(sheet.getByLabelText('Tahun'), '2018')
    await user.type(sheet.getByRole('textbox', { name: 'Alamat' }), 'Jl. Contoh No. 7')
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    expect(sheet.getByText('Isi tanggal, bulan, dan tahun lahir. Tahunnya empat angka.')).toBeInTheDocument()
    await user.clear(sheet.getByLabelText('Tahun'))
    await user.type(sheet.getByRole('textbox', { name: 'Mami' }), 'ibu contoh')
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    expect(await line().findByText('Tanyakan tanggal lahir, nomor HP, dan nama sekolah.')).toBeInTheDocument()
    expect(await kid('DBLE-0002')).toMatchObject({ mother_name: 'Ibu Contoh', address: 'Jl. Contoh No. 7', birth_date: null, father_name: null })
  })
  it('AB-13 kalau gagal tersimpan, isiannya tidak hilang', async () => {
    const { user, line } = await attend('Dominic Suryanto')
    await user.click(line().getByRole('button', { name: /^Lengkapi Data/ }))
    const sheet = within(screen.getByRole('dialog'))
    await user.type(sheet.getByRole('textbox'), '081200009999')
    server.online = false
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(sheet.getAllByRole('alert').some((item) => item.textContent !== '')).toBe(true))
    expect(sheet.getByRole('textbox')).toHaveValue('081200009999')
  })
  it('AB-13 tidak mengingatkan kalau hanya sekolahnya yang kosong, atau anaknya hanya sekali datang', async () => {
    expect(await kid('LOPB-9042')).toMatchObject({ school: null })
    const { user, line } = await attend('Eunike Halim')
    expect(line().queryByText('Data belum lengkap')).toBeNull()
    await server.query("update public.kids set one_time = true where id = 'HVSA-3318'")
    server.open(`/absen/${await server.serviceId(LIVE)}`)
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    const row = await button(/^Dominic Suryanto/)
    await user.click(row)
    await waitFor(() => expect(row).toHaveAttribute('aria-pressed', 'true'))
    expect(row.closest('li')).not.toHaveTextContent('Data belum lengkap')
  })
  it.skipIf(isArcadia)('AB-14 kartu yang sudah dicetak tetapi belum diambil diingatkan, dan bisa langsung ditandai', async () => {
    const { user, line } = await attend('Ivana Setiabudi')
    expect(line().getByText('Kartu belum diambil')).toBeInTheDocument()
    expect(line().getByText('Kartunya sudah dicetak.')).toBeInTheDocument()
    expect(line().queryByText('Data belum lengkap')).toBeNull()
    await user.click(line().getByRole('button', { name: 'Sudah Diambil, Ivana Setiabudi' }))
    await waitFor(() => expect(line().queryByText('Kartu belum diambil')).toBeNull())
    expect(await server.query("select card_delivered from public.kids where id = 'WJKM-5503'")).toEqual([{ card_delivered: true }])
    expect(await server.query("select kind from public.card_events where kid_id = 'WJKM-5503' order by id desc limit 1")).toEqual([{ kind: 'diambil' }])
  })
  it('AB-14 kartu yang sudah diambil atau belum dicetak tidak disebut', async () => {
    const cards = await server.query<{ name: string; printed: boolean; delivered: boolean }>(
      "select name, card_printed as printed, card_delivered as delivered from public.kids where id in ('MPLD-1093', 'LOPB-9042') order by id")
    expect(cards.map(({ printed, delivered }) => [printed, delivered])).toEqual([[false, false], [!isArcadia, !isArcadia]])
    const { user } = await attend('Benaya Kurnia')
    if (!isArcadia) await user.click(await button(/^Eunike Halim/))
    expect(screen.queryByText('Kartu belum diambil')).toBeNull()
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
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama atau ID' }), 'dominic')
    expect(await screen.findByText('Dominic', { selector: 'mark' })).toBeInTheDocument()
    const row = () => screen.getByRole('button', { name: /^Dominic Suryanto/ })
    expect(await button(/^Dominic Suryanto/)).toHaveAttribute('aria-pressed', 'false')
    const [kid] = await server.query<{ id: string }>("select id from public.kids where name = 'Dominic Suryanto'")
    expect(row()).toHaveTextContent(kid!.id)
    await user.click(row())
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'true'))
    expect(announced()).toContain('Dominic SuryantoHadir pukul 09.20')

    await new Promise((resolve) => setTimeout(resolve, 550))
    await user.click(row())
    const dialog = screen.getByRole('dialog', { name: 'Batalkan Absen Dominic?' })
    expect(within(dialog).queryAllByText(/poinnya berkurang 10/)).toHaveLength(isArcadia ? 1 : 0)
    await user.click(within(dialog).getByRole('button', { name: 'Batalkan Absen' }))
    await waitFor(() => expect(row()).toHaveAttribute('aria-pressed', 'false'))
  })

  it('anak yang belum terdaftar didaftarkan dari Cari Nama, lalu langsung diabsen', async () => {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama atau ID' }), 'yemima contoh')
    await user.click(await screen.findByRole('link', { name: 'Tambah Anak Baru' }))
    await heading('Tambah Anak')
    expect(screen.getByRole('textbox', { name: 'Nama Lengkap' })).toHaveValue('Yemima Contoh')
    await user.click(screen.getByRole('button', { name: 'Simpan dan Absen' }))
    await heading(LIVE)
    expect(await screen.findByText('Yemima Contoh sudah absen')).toBeInTheDocument()
    expect(await server.query("select a.method, a.service_id from public.attendance a join public.kids k on k.id = a.kid_id where k.name = 'Yemima Contoh'")).toEqual([
      { method: 'Manual', service_id: await server.serviceId(LIVE) },
    ])
  })
  it('kalau absennya gagal, anaknya tetap tersimpan dan kakak diberi tahu', async () => {
    const user = await openLive()
    await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama atau ID' }), 'yemima contoh')
    await user.click(await screen.findByRole('link', { name: 'Tambah Anak Baru' }))
    await heading('Tambah Anak')
    server.loseAnswer = 'record_attendance'
    await user.click(screen.getByRole('button', { name: 'Simpan dan Absen' }))
    expect(await screen.findByText('Tersimpan, tetapi belum diabsen')).toBeInTheDocument()
    expect(await server.query("select 1 as ada from public.kids where name = 'Yemima Contoh'")).toEqual([{ ada: 1 }])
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
    await user.click(screen.getByRole('button', { name: 'Kartu Anak' }))
    expect(await screen.findByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(await button('Batalkan'))
    expect(await screen.findByText(/, 2 anak hadir/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Kartu Anak' }))
    expect(await screen.findByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kartu yang Sama' }))
    expect(await screen.findByText('Sudah absen pukul 09.20')).toBeInTheDocument()
    expect(screen.getByText(/, 3 anak hadir/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'QR Asing' }))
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
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan Absen' }))
    expect(await screen.findByText(isArcadia ? /, 3 anak hadir/ : /, 1 anak hadir/)).toBeInTheDocument()
  })
  it('AB-15 Absen Susulan mencatat anak yang terlewat, tanpa jam datang dan tanpa pengingat', async () => {
    await server.setClock('12:00')
    const user = await openLive()
    await user.click(await button('Absen Susulan'))
    expect(screen.getByText('Absen susulan untuk Minggu, 27 Desember 2026.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Cari Nama' })).toHaveAttribute('aria-selected', 'true')
    const row = await button(/^Dominic Suryanto/)
    await user.click(row)
    expect(row).toHaveAttribute('aria-pressed', 'true')
    expect(row).toHaveTextContent('Susulan')
    expect(announced()).toContain('Dominic SuryantoTercatat hadir')
    expect(row.closest('li')).not.toHaveTextContent('Data belum lengkap')
    const id = await server.serviceId(LIVE)
    const saved = () => server.query("select to_char(attended_at at time zone 'Asia/Jakarta', 'HH24:MI') as at, method from public.attendance where service_id = $1 and kid_id = 'HVSA-3318'", [id])
    await waitFor(async () => expect(await saved()).toEqual([{ at: '12:00', method: 'Manual' }]))
    await user.click(screen.getByRole('button', { name: 'Selesai' }))
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    const line = (await screen.findAllByRole('listitem')).find((item) => item.textContent!.includes('Dominic Suryanto'))!
    expect(line).toHaveTextContent('Dicatat 27 Des pukul 12.00')
    // Yang salah tetap bisa dibatalkan (AB-9).
    await user.click(within(line).getByRole('button', { name: 'Batalkan absen Dominic Suryanto' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan Absen' }))
    await waitFor(async () => expect(await saved()).toEqual([]))
  })
  it('AB-15 tidak ditawarkan sebelum ditutup, juga di periode yang sudah dikunci', async () => {
    await openLive()
    await screen.findAllByRole('tab')
    expect(screen.queryByRole('button', { name: 'Absen Susulan' })).toBeNull()
    server.open(`/absen/${await server.serviceId(isArcadia ? 'Ibadah Anak Sore' : 'Ibadah Reguler V')}`)
    await screen.findByText(/^Absen dibuka pukul/)
    expect(screen.queryByRole('button', { name: 'Absen Susulan' })).toBeNull()
    if (!isArcadia) return
    server.open(`/absen/${await server.serviceId(MAIN, '2025-11-09')}`)
    await screen.findByText(/^Periode 2025-26 sudah ditutup/)
    expect(screen.queryByRole('button', { name: 'Absen Susulan' })).toBeNull()
  })
  it.runIf(isArcadia)('PR-4 absen di periode yang sudah ditutup hanya bisa dilihat', async () => {
    await server.openAs('superadmin', `/absen/${await server.serviceId(MAIN, '2025-11-09')}`)
    expect(await screen.findByText(/^Periode 2025-26 sudah ditutup/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Batalkan absen/ })).not.toBeInTheDocument()
  })
})
