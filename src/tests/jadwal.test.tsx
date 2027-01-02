import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, pickDate, pickTime, startServer, type TestServer } from '../test/app'

let server: TestServer
const screenIs = (wide: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide && query.includes('min-width'), addEventListener() {}, removeEventListener() {} }))
beforeEach(async () => {
  screenIs(false)
  server = await startServer()
})
afterEach(() => vi.unstubAllGlobals())

const idOf = async (block: string) =>
  (await server.query<{ id: string }>('select id from public.roster_blocks where name = $1 and special_date is null', [block]))[0]!.id
const at = async (block: string, day = '2026-12-27') => `/jadwal?bulan=${day.slice(0, 7)}&tanggal=${day}&ibadah=${await idOf(block)}`
const filled = async (block: string, task: string, day = '2026-12-27') =>
  (
    await server.query<{ name: string }>(
      `select coalesce(h.name, e.other_name) as name from public.roster_entries e
       join public.roster_rows r on r.id = e.row_id join public.roster_blocks b on b.id = r.block_id left join public.helpers h on h.id = e.helper_id
       where b.name = $1 and r.name = $2 and e.day = $3 order by e.id`,
      [block, task, day],
    )
  ).map((item) => item.name)
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name })
const isMain = (button: HTMLElement) => button.style.getPropertyValue('--key-face') === 'var(--primary-face)'

/** JD-12: bulan yang jadwalnya sudah dibuat, beserta kegiatannya. */
const make = async (month = '2027-01') => {
  await server.query('insert into public.roster_months (month, made_at) values ($1, private.clock())', [`${month}-01`])
  await server.query('select private.sync_services()')
}
const planned = async (day: string) =>
  (await server.query<{ s: string }>("select to_char(start_time, 'HH24.MI') || ' ' || name as s from public.services where service_date = $1 order by start_time, name", [day])).map((item) => item.s)

describe.runIf(branch.features.serviceSchedule)('Jadwal Pelayanan', () => {
  it('terbuka di hari Minggu terdekat, dengan dress code, izin, dan jumlah yang belum diisi', async () => {
    await server.openAs('pembina', '/jadwal')
    const info = await screen.findByRole('region', { name: 'Minggu, 27 Desember 2026' })
    expect(info).toHaveTextContent('Colorful')
    expect(info).toHaveTextContent('Priskila Wardhana')
    const [empty] = await server.query<{ n: number }>(
      `select count(*)::int as n from public.roster_rows r join public.roster_blocks b on b.id = r.block_id
       where b.name = 'Ibadah Reguler I' and not exists (select 1 from public.roster_entries e where e.row_id = r.id and e.day = '2026-12-27')`,
    )
    expect(screen.getByRole('region', { name: 'Ibadah Reguler I' })).toHaveTextContent(`${empty!.n} tugas belum diisi`)
    expect(within(screen.getByRole('group', { name: 'Pilih ibadah' })).getAllByRole('button')).toHaveLength(8)
  })

  describe('JD-11 menerbitkan jadwal', () => {
    const JANUARY = '/jadwal?bulan=2027-01'
    const fill = (task: string, helper: string, block = 'Ibadah Reguler I') =>
      server.query(
        `insert into public.roster_entries (row_id, day, helper_id) select r.id, '2027-01-03', h.id from public.roster_rows r join public.roster_blocks b on b.id = r.block_id, public.helpers h
         where b.name = $1 and b.special_date is null and r.name = $2 and h.name = $3`,
        [block, task, helper],
      )

    it('kakak pembina belum bisa melihat draf, lalu melihatnya setelah terbit', async () => {
      await make()
      await fill('WL 1', 'Aurelia Mahesti')
      await server.openAs('pembina', JANUARY)
      await heading('Jadwal Januari 2027 belum terbit')
      expect(screen.queryByText('WL 1')).toBeNull()
      expect(screen.getByRole('button', { name: 'Bagikan' })).toBeDisabled()

      // Internet lambat: jadwal belum bisa diterbitkan sebelum terlihat siapa yang perlu dikabari sendiri.
      let answer = () => {}
      server.hold = { match: 'roster_news', until: new Promise((resolve) => (answer = resolve)) }
      const user = await server.openAs('superadmin', JANUARY)
      const draft = await screen.findByRole('region', { name: 'Jadwal Januari 2027 belum terbit' })
      // Tombol utamanya hanya satu: menerbitkan dulu, baru membagikan.
      expect(isMain(within(draft).getByRole('button', { name: 'Terbitkan' }))).toBe(true)
      expect(isMain(screen.getByRole('button', { name: 'Bagikan' }))).toBe(false)
      await user.click(within(draft).getByRole('button', { name: 'Terbitkan' }))
      const sheet = await dialog('Terbitkan Jadwal Januari 2027?')
      expect(sheet).toHaveTextContent(/\d+ tugas belum diisi/)
      expect(within(sheet).getByRole('button', { name: 'Terbitkan' })).toBeDisabled()
      server.hold = null
      answer()
      expect((await within(sheet).findByRole('heading', { name: '1 Kakak Perlu Dikabari Sendiri' })).closest('section')).toHaveTextContent('Aurelia Mahesti')
      await user.click(within(sheet).getByRole('button', { name: 'Terbitkan' }))
      expect(await screen.findByText('Sudah terbit sejak 27 Desember 2026')).toBeInTheDocument()
      await waitFor(() => expect(isMain(screen.getByRole('button', { name: 'Bagikan' }))).toBe(true))

      await server.openAs('pembina', JANUARY)
      expect(await screen.findByRole('region', { name: 'Minggu, 3 Januari 2027' })).toBeInTheDocument()
    })
    it('JD-12 bulan yang belum dibuat kosong sampai Super Admin membuatnya, lalu kegiatannya ikut ada', async () => {
      const user = await server.openAs('superadmin', JANUARY)
      await heading('Belum ada jadwal Januari 2027')
      expect(screen.getByRole('button', { name: 'Bagikan' })).toBeDisabled()
      expect(screen.queryByRole('group', { name: 'Pilih ibadah' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Terbitkan' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Buat Jadwal' }))
      const sheet = await dialog('Buat Jadwal Januari 2027')
      // Tanggal pertama sudah terbuka dengan jam biasanya, dan tidak ada yang perlu diisi.
      const dates = () => within(within(sheet).getByRole('group', { name: 'Pilih tanggal' })).getAllByRole('button').map((item) => item.getAttribute('aria-label'))
      expect(dates()).toEqual([...['3', '10', '17', '24', '31'].map((n) => `Minggu, ${n} Januari 2027`), 'Tambah Hari Khusus'])
      expect(within(within(sheet).getByRole('region', { name: 'Minggu, 3 Januari 2027' })).getAllByRole('listitem').map((item) => item.textContent)).toContain('16.30Ibadah Reguler V')
      expect(sheet).toHaveTextContent('Kegiatan untuk 40 ibadah ini ikut dibuat.')
      expect(await planned('2027-01-10')).toEqual([])

      // Satu tanggal dengan jam lain dan satu ibadah ditiadakan, langsung di lembar yang sama.
      await user.click(within(sheet).getByRole('button', { name: 'Minggu, 10 Januari 2027' }))
      const times = within(sheet).getByRole('region', { name: 'Minggu, 10 Januari 2027' })
      await pickTime(user, 'Jam Ibadah Reguler V', '16:00', 'Jam Ibadah Reguler V, 16.30')
      expect(times).toHaveTextContent('Biasanya 16.30')
      await user.click(within(times).getByRole('switch', { name: /^Ibadah Reguler VI/ }))
      expect(dates().slice(0, 3)).toEqual(['Minggu, 3 Januari 2027', 'Minggu, 10 Januari 2027, diubah', 'Minggu, 17 Januari 2027'])
      expect(sheet).toHaveTextContent('Kegiatan untuk 39 ibadah ini ikut dibuat.')

      // Batal tidak membuang perubahannya diam-diam.
      await user.click(within(sheet).getByRole('button', { name: 'Batal' }))
      await user.click(within(await dialog('Keluar tanpa Menyimpan?')).getByRole('button', { name: 'Lanjut Mengisi' }))
      const again = await dialog('Buat Jadwal Januari 2027')
      expect(within(again).getByRole('button', { name: 'Minggu, 10 Januari 2027, diubah' })).toHaveAttribute('aria-pressed', 'true')

      await user.click(within(again).getByRole('button', { name: 'Buat Jadwal' }))
      expect(await screen.findByText('Jadwal Januari 2027 dan 39 kegiatannya sudah dibuat')).toBeVisible()
      expect(await screen.findByRole('group', { name: 'Pilih ibadah' })).toBeInTheDocument()
      expect((await planned('2027-01-10')).at(-1)).toBe('16.00 Ibadah Reguler V')
      expect((await planned('2027-01-17')).slice(-2)).toEqual(['16.30 Ibadah Reguler V', '18.30 Ibadah Reguler VI'])
      await user.click(screen.getByRole('button', { name: /10 Jan$/ }))
      expect(screen.getByRole('button', { name: 'Ibadah Reguler V' })).toHaveAccessibleDescription('16.00')
      expect(screen.queryByRole('button', { name: 'Ibadah Reguler VI' })).toBeNull()
      expect(screen.getByText('Tidak ada Ibadah Reguler VI')).toBeVisible()

      // Bulan berikutnya belum dibuat, jadi tetap kosong. Bulan yang sudah lewat tidak bisa dibuat lagi.
      await user.click(screen.getByRole('button', { name: 'Bulan berikutnya' }))
      await heading('Belum ada jadwal Februari 2027')
      await server.openAs('superadmin', '/jadwal?bulan=2026-10')
      await heading('Belum ada jadwal Oktober 2026')
      expect(screen.queryByRole('button', { name: 'Buat Jadwal' })).toBeNull()

      await server.openAs('pembina', '/jadwal?bulan=2027-02')
      await heading('Jadwal Februari 2027 belum terbit')
      expect(screen.queryByRole('button', { name: 'Buat Jadwal' })).toBeNull()
    })
    it('JD-6 hari khusus bisa ditambahkan sebelum jadwalnya dibuat', async () => {
      const user = await server.openAs('superadmin', JANUARY)
      await user.click(await screen.findByRole('button', { name: 'Buat Jadwal' }))
      await user.click(within(await dialog('Buat Jadwal Januari 2027')).getByRole('button', { name: 'Tambah Hari Khusus' }))
      const sheet = await dialog('Tambah Hari Khusus')
      await user.type(within(sheet).getByRole('textbox', { name: 'Nama Hari' }), 'Tahun Baru')
      await pickDate(user, 'Tanggal', '2027-01-01')
      await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
      const back = await dialog('Buat Jadwal Januari 2027')
      expect(await screen.findByText('Tahun Baru ditambahkan')).toBeInTheDocument()
      expect(await within(back).findByRole('button', { name: 'Tahun Baru, Jumat, 1 Januari 2027' })).toHaveAttribute('aria-pressed', 'true')
      expect(within(within(back).getByRole('region', { name: 'Tahun Baru, Jumat, 1 Januari 2027' })).getAllByRole('switch')).toHaveLength(8)

      // Yang salah dibuat bisa dihapus dari sini juga.
      await user.click(within(back).getByRole('button', { name: 'Hapus Jadwal Tahun Baru' }))
      await user.click(within(await dialog('Hapus Jadwal Tahun Baru?')).getByRole('button', { name: 'Hapus Jadwal Tahun Baru' }))
      const empty = await dialog('Buat Jadwal Januari 2027')
      await waitFor(() => expect(within(empty).queryByRole('button', { name: /^Tahun Baru/ })).toBeNull())
      await user.click(within(empty).getByRole('button', { name: 'Tambah Hari Khusus' }))
      await user.type(within(await dialog('Tambah Hari Khusus')).getByRole('textbox', { name: 'Nama Hari' }), 'Tahun Baru')
      await pickDate(user, 'Tanggal', '2027-01-01')
      await user.click(screen.getByRole('button', { name: 'Simpan' }))
      await screen.findByRole('button', { name: 'Tahun Baru, Jumat, 1 Januari 2027' })
      await user.click(within(await dialog('Buat Jadwal Januari 2027')).getByRole('button', { name: 'Buat Jadwal' }))
      expect(await screen.findByText('Jadwal Januari 2027 dan 48 kegiatannya sudah dibuat')).toBeVisible()
      expect(await planned('2027-01-01')).toHaveLength(8)
    })
    it('JD-13 jam satu tanggal bisa diubah setelah jadwalnya dibuat, dan kegiatannya ikut berubah', async () => {
      await make()
      const user = await server.openAs('superadmin', `${JANUARY}&tanggal=2027-01-17`)
      await user.click(await screen.findByRole('button', { name: 'Ubah Jam Ibadah' }))
      const sheet = await dialog('Minggu, 17 Januari 2027')
      await pickTime(user, 'Jam Ibadah Reguler I', '08:00', 'Jam Ibadah Reguler I, 07.30')
      await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
      await waitFor(() => expect(screen.getByRole('button', { name: 'Ibadah Reguler I' })).toHaveAccessibleDescription('08.00'))
      expect((await planned('2027-01-17'))[0]).toBe('08.00 Ibadah Reguler I')
      expect((await planned('2027-01-24'))[0]).toBe('07.30 Ibadah Reguler I')

      screenIs(true)
      await server.openAs('superadmin', `${JANUARY}&tampilan=bulan`)
      const table = await screen.findByRole('table')
      expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Tugas', '3 Jan', '10 Jan', '17 Jan08.00', '24 Jan', '31 Jan'])
    })
    it('JD-14 mengubah atau menghapus kegiatannya ikut mengubah jadwal tanggal itu', async () => {
      await make()
      const id = await server.serviceId('Ibadah Reguler I', '2027-01-10')
      const user = await server.openAs('superadmin', `/kegiatan/${id}/ubah`)
      await screen.findByLabelText('Jam Mulai')
      await pickTime(user, 'Jam Mulai', '08:15')
      expect(screen.getByText(/Jam di jadwal pelayanan ikut berubah\./)).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Simpan' }))
      await heading('Kegiatan')
      const second = await server.serviceId('Ibadah Reguler II', '2027-01-10')
      await server.openAs('superadmin', `/kegiatan/${second}/ubah`)
      await user.click(await screen.findByRole('button', { name: 'Hapus Kegiatan' }))
      const sure = await dialog('Hapus Ibadah Reguler II?')
      expect(sure).toHaveTextContent('Ibadah ini juga hilang dari jadwal pelayanan tanggal itu.')
      await user.click(within(sure).getByRole('button', { name: 'Hapus Kegiatan' }))
      await heading('Kegiatan')
      await server.openAs('superadmin', `${JANUARY}&tanggal=2027-01-10`)
      expect(await screen.findByRole('button', { name: 'Ibadah Reguler I' })).toHaveAccessibleDescription('08.15')
      expect(screen.queryByRole('button', { name: 'Ibadah Reguler II' })).toBeNull()
    })
    it('Hari Ini mengingatkan Super Admin kalau jadwal minggu depan belum dibuat', async () => {
      const user = await server.openAs('superadmin', '/')
      await user.click(await screen.findByRole('link', { name: 'Jadwal Januari 2027 belum dibuat' }))
      await heading('Belum ada jadwal Januari 2027')
      await server.openAs('pembina', '/')
      await heading(/^Shalom/)
      expect(screen.queryByRole('link', { name: /belum dibuat$/ })).toBeNull()
      await make()
      await server.openAs('superadmin', '/')
      await heading(/^Shalom/)
      await waitFor(() => expect(server.calls.filter((call) => call.includes('roster_month')).length).toBeGreaterThan(0))
      expect(screen.queryByRole('link', { name: /belum dibuat$/ })).toBeNull()
    })
    it('NT-1 yang berubah setelah terbit bisa dikabarkan lagi', async () => {
      await make()
      await fill('WL 1', 'Aurelia Mahesti')
      const user = await server.openAs('superadmin', JANUARY)
      await user.click(await screen.findByRole('button', { name: 'Terbitkan' }))
      const publish = within(await dialog(/^Terbitkan Jadwal/)).getByRole('button', { name: 'Terbitkan' })
      await waitFor(() => expect(publish).toBeEnabled())
      await user.click(publish)
      await screen.findByText('Sudah terbit sejak 27 Desember 2026')
      await server.query("delete from public.roster_entries where day = '2027-01-03'")
      await fill('WL 1', 'Galuh Permadi')

      await server.openAs('superadmin', JANUARY)
      const changed = await screen.findByRole('region', { name: '2 kakak belum dikabari' })
      await user.click(within(changed).getByRole('button', { name: 'Kabari' }))
      const sheet = await dialog('Kabari Perubahan Jadwal?')
      expect(sheet).toHaveTextContent('Aurelia Mahesti (tugasnya dicabut), Galuh Permadi')
      await user.click(within(sheet).getByRole('button', { name: 'Kirim Kabar' }))
      await waitFor(() => expect(screen.queryByRole('region', { name: /belum dikabari$/ })).toBeNull())
    })
    it('dari peringatan langsung ke tugas yang masih kosong', async () => {
      await make()
      await fill('WL 1', 'Aurelia Mahesti')
      const user = await server.openAs('superadmin', JANUARY)
      await user.click(await screen.findByRole('button', { name: 'Terbitkan' }))
      await user.click(within(await dialog(/^Terbitkan Jadwal/)).getByRole('button', { name: 'Lihat' }))
      expect(await screen.findByRole('button', { name: 'Hapus filter Keadaan Tugas: Belum diisi' })).toBeInTheDocument()
      const main = within(screen.getByRole('main'))
      expect(main.getAllByText('Belum diisi').length).toBeGreaterThan(5)
      expect(main.queryByText('Aurelia Mahesti')).toBeNull()
    })
  })

  it('mencari nama kakak di sebulan penuh, lalu menyaring lagi menurut ibadah', async () => {
    const expected = async (extra = '') =>
      (await server.query<{ n: number }>(
        `select count(distinct (e.day, e.row_id))::int as n from public.roster_entries e join public.helpers h on h.id = e.helper_id join public.roster_rows r on r.id = e.row_id join public.roster_blocks b on b.id = r.block_id
         where h.name = 'Aurelia Mahesti' and e.day between '2026-12-01' and '2026-12-31' ${extra}`,
      ))[0]!.n
    const user = await server.openAs('pembina', '/jadwal')
    await user.type(await screen.findByRole('searchbox', { name: 'Cari kakak atau tugas' }), 'aurelia mahesti')
    const all = await expected()
    expect(all).toBeGreaterThan(1)
    expect(await screen.findByText(new RegExp(`^${all} dari [\\d.]+ tugas$`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(screen.getByRole('combobox', { name: 'Ibadah' }))
    await user.click(screen.getByRole('option', { name: /^Ibadah Reguler I, 07\.30/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Ibadah' })).getByRole('button', { name: 'Selesai' }))
    const some = await expected("and b.name = 'Ibadah Reguler I'")
    expect(screen.getByRole('button', { name: some > 0 ? `Lihat ${some} Tugas` : 'Tidak Ada yang Cocok' })).toBeInTheDocument()
  })

  it('AK-7 pembina hanya membaca: tidak ada tombol mengisi, menyalin, atau mengubah format', async () => {
    const user = await server.openAs('pembina', await at('Ibadah Reguler I'))
    const section = await screen.findByRole('region', { name: 'Ibadah Reguler I' })
    expect(section).toHaveTextContent('WL 1')
    expect(within(section).queryAllByRole('button')).toEqual([])
    for (const name of ['Ubah', 'Salin Jadwal']) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ubah Format' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Bagikan' }))
    await dialog('Bagikan Jadwal')
    await server.openAs('pembina', '/jadwal/format')
    await heading('Jadwal Pelayanan')
  })

  it('JD-3 memberi tanda untuk yang izin dan yang dijadwalkan di dua ibadah di jam yang sama', async () => {
    const user = await server.openAs('pembina', await at('English Service II'))
    const english = await screen.findByRole('region', { name: 'English Service II' })
    expect(english).toHaveTextContent('Jesslyn Ardiwinata' + 'juga di Ibadah Reguler II pukul 09.30')
    const tile = screen.getByRole('button', { name: 'Ibadah Reguler III' })
    expect(tile).toHaveAccessibleDescription('11.30')
    await user.click(tile)
    const third = await screen.findByRole('region', { name: 'Ibadah Reguler III' })
    expect(third).toHaveTextContent('Priskila Wardhanasedang izin')
  })

  it('JD-2 mengisi satu tugas dengan pembina dan nama lain, lalu langsung terlihat', async () => {
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I'))
    await user.click(await screen.findByRole('button', { name: /^Kelas Kecil/ }))
    const sheet = await dialog('Kelas Kecil')
    // JD-4: pasukan ibadah itu di atas, lalu pasukan lain. Yang tidak aktif tidak ditawarkan.
    expect(within(sheet).getAllByRole('group').map((item) => item.querySelector('legend')?.textContent)).toEqual(['Pasukan 1', 'Pasukan lain'])
    expect(within(within(sheet).getByRole('group', { name: 'Pasukan 1' })).getByRole('checkbox', { name: /Aurelia Mahesti/ })).toBeInTheDocument()
    expect(within(sheet).queryByRole('checkbox', { name: /Lavinia/ })).toBeNull()
    await user.type(within(sheet).getByRole('searchbox'), 'aurelia')
    await user.click(within(sheet).getByRole('checkbox', { name: /Aurelia Mahesti/ }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Nama di Luar Daftar Pembina' }), 'anak, ')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    // Dibaca lewat nama tombolnya, karena inisial di lingkaran tidak ikut dibacakan.
    await waitFor(() => expect(screen.getByRole('button', { name: /^Kelas Kecil/ })).toHaveAccessibleName(/Aurelia Mahesti ?Anak$/))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await filled('Ibadah Reguler I', 'Kelas Kecil')).toEqual(['Aurelia Mahesti', 'Anak'])
  })

  it('kalau gagal tersimpan, lembarnya tetap terbuka dan pilihannya tidak hilang', async () => {
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I'))
    await user.click(await screen.findByRole('button', { name: /^Kelas Kecil/ }))
    const sheet = await dialog('Kelas Kecil')
    const choice = within(sheet).getByRole('checkbox', { name: /Aurelia Mahesti/ })
    await user.click(choice)
    server.online = false
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(await within(sheet).findByText(/tidak ada koneksi|tidak tersambung|internet/i)).toBeVisible()
    expect(choice).toBeChecked()
    expect(await filled('Ibadah Reguler I', 'Kelas Kecil')).toEqual([])
  })

  it('JD-5 menyalin satu ibadah dari minggu sebelumnya, termasuk dari bulan sebelumnya', async () => {
    await make()
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I', '2027-01-03'))
    await user.click(await screen.findByRole('button', { name: 'Salin Jadwal' }))
    const sheet = await dialog('Salin ke 3 Januari 2027')
    expect(within(sheet).getByRole('combobox', { name: 'Dari Tanggal' })).toHaveTextContent('27 Desember 2026')
    await choose(user, 'Dari Tanggal', /20 Desember 2026/)
    await user.click(within(sheet).getByRole('button', { name: 'Salin' }))
    expect(await screen.findByText('21 tugas terisi')).toBeVisible()
    expect(await filled('Ibadah Reguler I', 'WL 1', '2027-01-03')).toEqual(await filled('Ibadah Reguler I', 'WL 1', '2026-12-20'))
    expect(await filled('Ibadah Reguler II', 'WL 1', '2027-01-03')).toEqual([])
  })

  it('JD-7 mengubah dress code dan izin', async () => {
    const user = await server.openAs('superadmin', '/jadwal')
    await user.click(await screen.findByRole('button', { name: 'Ubah' }))
    const sheet = await dialog('Minggu, 27 Desember 2026')
    await user.clear(within(sheet).getByRole('textbox', { name: 'Dress Code' }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Dress Code' }), 'Pastel')
    expect(within(sheet).queryByRole('textbox', { name: 'Catatan' })).toBeNull()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Priskila Wardhana' }))
    // Yang izin bisa banyak, jadi semua namanya terlihat di dekat Simpan walaupun daftarnya sedang disaring.
    await user.click(within(sheet).getByRole('checkbox', { name: 'Galuh Permadi' }))
    await user.type(within(sheet).getByRole('searchbox'), 'adriel')
    await user.click(within(sheet).getByRole('checkbox', { name: 'Adriel Natakusuma' }))
    expect(within(sheet).getAllByRole('checkbox')).toHaveLength(1)
    expect(within(sheet).getByRole('status')).toHaveTextContent('Adriel Natakusuma')
    expect(within(sheet).getByRole('status')).toHaveTextContent('Galuh Permadi')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    const info = screen.getByRole('region', { name: 'Minggu, 27 Desember 2026' })
    await waitFor(() => expect(info).toHaveTextContent('Pastel'))
    expect(within(info).getAllByRole('listitem').map((item) => item.textContent).sort()).toEqual(['ANAdriel Natakusuma', 'GPGaluh Permadi'])
  })

  it('JD-7 izin per ibadah hanya memberi tanda pada ibadah tersebut', async () => {
    const user = await server.openAs('superadmin', '/jadwal')
    await user.click(await screen.findByRole('button', { name: 'Ubah' }))
    const sheet = await dialog('Minggu, 27 Desember 2026')
    await user.click(within(sheet).getByRole('checkbox', { name: 'Priskila Wardhana' }))
    await user.click(within(sheet).getByRole('checkbox', { name: 'Priskila Wardhana' }))
    const scope = within(sheet).getByRole('group', { name: 'Izin Priskila Wardhana' })
    expect(within(scope).getByRole('button', { name: 'Sehari Penuh' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(scope).getByRole('button', { name: /^Reguler II\s/ }))
    expect(within(scope).getByRole('button', { name: /^Reguler II\s/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(scope).getByRole('button', { name: 'Sehari Penuh' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(sheet).getByRole('status')).toHaveTextContent('Priskila WardhanaReguler II')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    const info = screen.getByRole('region', { name: 'Minggu, 27 Desember 2026' })
    await waitFor(() => expect(info).toHaveTextContent('Priskila WardhanaReguler II'))
    await user.click(screen.getByRole('button', { name: 'Ibadah Reguler III' }))
    const third = await screen.findByRole('region', { name: 'Ibadah Reguler III' })
    expect(third).toHaveTextContent('Priskila Wardhana')
    expect(third).not.toHaveTextContent('sedang izin')
  })

  // Alurnya paling panjang di sini, jadi waktunya dilonggarkan untuk laptop yang sedang lambat.
  it('JD-6 membuat hari khusus, mengubah formatnya, lalu menghapusnya', { timeout: 60_000 }, async () => {
    await make()
    const user = await server.openAs('superadmin', '/jadwal/format')
    await user.click(await screen.findByRole('button', { name: 'Tambah Hari Khusus' }))
    const sheet = await dialog('Tambah Hari Khusus')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(within(sheet).getByText('Isi nama harinya dulu.')).toBeVisible()
    await user.type(within(sheet).getByRole('textbox', { name: 'Nama Hari' }), 'Tahun Baru')
    await pickDate(user, 'Tanggal', '2027-01-01')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await screen.findByRole('heading', { name: 'Tahun Baru, Jumat, 1 Januari 2027' }, { timeout: 15_000 })
    expect(screen.queryByRole('button', { name: 'Salin Jadwal' })).toBeNull()

    await user.click(screen.getByRole('link', { name: 'Ubah Format Tahun Baru' }))
    await heading('Format Tahun Baru')
    await user.click(screen.getAllByRole('button', { name: 'Ubah Ibadah' })[0]!)
    const edit = await dialog('Ubah Ibadah')
    await user.clear(within(edit).getByRole('textbox', { name: 'Nama Ibadah' }))
    await user.type(within(edit).getByRole('textbox', { name: 'Nama Ibadah' }), 'Ibadah Tahun Baru')
    await pickTime(user, 'Jam Mulai', '10:00')
    await user.click(within(edit).getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Ibadah Tahun Baru, 10.00')).toBeVisible()
    expect(await planned('2027-01-01')).toContain('10.00 Ibadah Tahun Baru')

    await user.click(screen.getByRole('button', { name: 'Hapus Jadwal Tahun Baru' }))
    await user.click(within(await dialog('Hapus Jadwal Tahun Baru?')).getByRole('button', { name: 'Hapus Jadwal Tahun Baru' }))
    await heading('Januari 2027')
    await waitFor(() => expect(screen.queryByRole('button', { name: /Tahun Baru/ })).toBeNull())
    expect(await server.query('select 1 from public.roster_blocks where special_date is not null')).toEqual([])
    expect(await planned('2027-01-01')).toEqual([])
    expect(await idOf('Ibadah Reguler I')).toBeTruthy()
  })

  it('format mingguan: menambah, memindahkan, dan menghapus tugas', async () => {
    const user = await server.openAs('superadmin', '/jadwal/format')
    const block = (await screen.findByText('Ibadah Reguler VI, 18.30')).closest('details')!
    await user.click(within(block).getByRole('button', { name: 'Tambah Tugas' }))
    const add = await dialog('Tambah Tugas')
    await user.type(within(add).getByRole('textbox', { name: 'Nama Tugas' }), 'Fotografer')
    await user.click(within(add).getByRole('button', { name: 'Simpan' }))
    expect(within(add).getByText('Pilih bagiannya dulu.')).toBeVisible()
    await user.click(within(add).getByRole('button', { name: 'PW' }))
    await user.click(within(add).getByRole('button', { name: 'Simpan' }))
    const tasks = () => within(within(block).getByRole('region', { name: 'PW' })).getAllByRole('listitem').map((item) => item.querySelector('button')!.textContent)
    await waitFor(() => expect(tasks()).toHaveLength(4))
    expect(tasks()[3]).toBe('Fotografer')
    await user.click(within(block).getByRole('button', { name: 'Naikkan Fotografer' }))
    await waitFor(() => expect(tasks()[2]).toBe('Fotografer'))
    await user.click(within(block).getByRole('button', { name: 'Ubah Fotografer' }))
    await user.click(within(await dialog('Ubah Tugas')).getByRole('button', { name: 'Hapus Tugas' }))
    await user.click(within(await dialog('Hapus Fotografer?')).getByRole('button', { name: 'Hapus Tugas' }))
    await waitFor(() => expect(tasks()).toHaveLength(3))
  })

  it('di laptop tanggal mana pun bisa diisi, dan Satu Bulan hanya untuk dibaca', async () => {
    screenIs(true)
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I'))
    await user.click(await screen.findByRole('button', { name: /6 Des$/ }))
    await user.click(await screen.findByRole('button', { name: /^Kelas Kecil/ }))
    const sheet = await dialog('Kelas Kecil')
    expect(sheet).toHaveTextContent('Ibadah Reguler I, Minggu, 6 Desember 2026')
    for (const box of within(sheet).getAllByRole<HTMLInputElement>('checkbox')) if (box.checked) await user.click(box)
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Kelas Kecil/ })).toHaveTextContent('Belum diisi'))
    expect(await filled('Ibadah Reguler I', 'Kelas Kecil', '2026-12-06')).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Satu Bulan' }))
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Tugas', '6 DesBiru', '13 DesMerah putih', '20 DesBebas rapi', '27 DesColorful',
    ])
    expect(within(table).queryAllByRole('button')).toEqual([])
    expect(within(table).getByRole('row', { name: /^Kelas Kecil Belum diisi/ })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Pilih tanggal' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Per Tanggal' }))
    expect(await screen.findByRole('region', { name: 'Minggu, 6 Desember 2026' })).toBeInTheDocument()
  })

  it('di HP tombolnya membuka menu bagikan', async () => {
    const share = vi.fn(async (_: ShareData) => {})
    const touch = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('coarse'), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
    Object.assign(navigator, { share, canShare: () => true })
    try {
      const user = await server.openAs('pembina', '/jadwal')
      const open = await screen.findByRole('button', { name: 'Bagikan' })
      await waitFor(() => expect(open).toBeEnabled())
      await user.click(open)
      const sheet = within(await dialog('Bagikan Jadwal'))
      await user.click(sheet.getByRole('button', { name: 'Teks' }))
      await user.click(sheet.getByRole('button', { name: 'Bagikan Teks' }))
      expect(share.mock.calls[0]![0].text).toContain('27 Desember 2026')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    } finally {
      touch.mockRestore()
      Reflect.deleteProperty(navigator, 'share')
      Reflect.deleteProperty(navigator, 'canShare')
    }
  })

  it('teks satu tanggal disalin untuk ditempel di grup, tanpa nomor HP', async () => {
    const user = await server.openAs('pembina', '/jadwal')
    const share = await screen.findByRole('button', { name: 'Bagikan' })
    await waitFor(() => expect(share).toBeEnabled())
    await user.click(share)
    const sheet = within(await dialog('Bagikan Jadwal'))
    await user.click(sheet.getByRole('button', { name: 'Teks' }))
    // Isinya terlihat dulu sebelum disalin.
    expect(sheet.getByText('Semua ibadah, 27 Desember 2026')).toBeInTheDocument()
    expect(sheet.getByText('Jadwal Pelayanan Anak')).toBeInTheDocument()
    await user.click(sheet.getByRole('button', { name: 'Salin Teks' }))
    expect(await screen.findByText('Teks disalin. Tempel di grup WhatsApp.')).toBeVisible()
    const copied = await navigator.clipboard.readText()
    expect(copied).toContain('*Ibadah Reguler II, 09.30*')
    expect(copied).toContain('Kelas Batita: -')
    expect(copied).not.toMatch(/0813|62813/)
  })

  it('jadwal terakhir tetap terbaca tanpa koneksi', async () => {
    await server.openAs('pembina', '/jadwal')
    await screen.findByRole('region', { name: 'Minggu, 27 Desember 2026' })
    await new Promise((done) => setTimeout(done, 1000))
    server.online = false
    server.open(await at('Ibadah Reguler I'))
    expect(await screen.findByRole('region', { name: 'Ibadah Reguler I' })).toHaveTextContent('WL 1')
  })
})
