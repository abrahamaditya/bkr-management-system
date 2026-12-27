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

describe.runIf(branch.features.serviceSchedule)('Jadwal Pelayanan', () => {
  it('terbuka di hari Minggu terdekat, dengan dress code, izin, dan jumlah yang belum diisi', async () => {
    await server.openAs('pembina', '/jadwal')
    const info = await screen.findByRole('region', { name: 'Minggu, 27 Desember 2026' })
    expect(info).toHaveTextContent('Colorful')
    expect(info).toHaveTextContent('Priskila Wardhana')
    const [empty] = await server.query<{ n: number }>(
      "select count(*)::int as n from public.roster_rows r where not exists (select 1 from public.roster_entries e where e.row_id = r.id and e.day = '2026-12-27')",
    )
    expect(info).toHaveTextContent(`${empty!.n} tugas belum diisi di tanggal ini`)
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
      await user.click(within(draft).getByRole('button', { name: 'Terbitkan' }))
      const sheet = await dialog('Terbitkan Jadwal Januari 2027?')
      expect(sheet).toHaveTextContent(/\d+ tugas belum diisi/)
      expect(within(sheet).getByRole('button', { name: 'Terbitkan' })).toBeDisabled()
      server.hold = null
      answer()
      expect((await within(sheet).findByRole('heading', { name: '1 Kakak Perlu Dikabari Sendiri' })).closest('section')).toHaveTextContent('Aurelia Mahesti')
      await user.click(within(sheet).getByRole('button', { name: 'Terbitkan' }))
      expect(await screen.findByText('Sudah terbit sejak 27 Desember 2026')).toBeInTheDocument()

      await server.openAs('pembina', JANUARY)
      expect(await screen.findByRole('region', { name: 'Minggu, 3 Januari 2027' })).toBeInTheDocument()
    })
    it('NT-1 yang berubah setelah terbit bisa dikabarkan lagi', async () => {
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
      await user.click(within(sheet).getByRole('button', { name: 'Kirim kabar' }))
      await waitFor(() => expect(screen.queryByRole('region', { name: /belum dikabari$/ })).toBeNull())
    })
    it('dari peringatan langsung ke tugas yang masih kosong', async () => {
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
    expect(screen.getByRole('button', { name: some > 0 ? `Lihat ${some} tugas` : 'Tidak ada yang cocok' })).toBeInTheDocument()
  })

  it('AK-7 pembina hanya membaca: tidak ada tombol mengisi, menyalin, atau mengubah format', async () => {
    const user = await server.openAs('pembina', await at('Ibadah Reguler I'))
    const section = await screen.findByRole('region', { name: 'Ibadah Reguler I' })
    expect(section).toHaveTextContent('WL 1')
    expect(within(section).queryAllByRole('button')).toEqual([])
    for (const name of ['Ubah info', 'Salin jadwal']) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ubah format' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Bagikan' }))
    await dialog('Bagikan Jadwal')
    await server.openAs('pembina', '/jadwal/format')
    await heading('Jadwal Pelayanan')
  })

  it('JD-3 memberi tanda untuk yang izin dan yang dijadwalkan di dua ibadah di jam yang sama', async () => {
    const user = await server.openAs('pembina', await at('English Service II'))
    const english = await screen.findByRole('region', { name: 'English Service II' })
    expect(english).toHaveTextContent('Jesslyn Ardiwinata' + 'juga di Ibadah Reguler II pukul 09.30')
    await user.click(screen.getByRole('button', { name: /^Ibadah Reguler III / }))
    const third = await screen.findByRole('region', { name: 'Ibadah Reguler III' })
    expect(third).toHaveTextContent('Priskila Wardhanasedang izin')
  })

  it('JD-2 mengisi satu tugas dengan pembina dan nama lain, lalu langsung terlihat', async () => {
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I'))
    await user.click(await screen.findByRole('button', { name: /^Kelas Kecil/ }))
    const sheet = await dialog('Kelas Kecil')
    const fits = within(sheet).getByRole('group', { name: 'Bisa mengisi Firman' })
    // Yang satu pasukan di atas, dan yang tidak aktif tidak ditawarkan.
    expect(within(fits).getAllByRole('checkbox')[0]).toHaveAccessibleName(/Pasukan 1/)
    expect(within(sheet).queryByRole('checkbox', { name: /Lavinia/ })).toBeNull()
    await user.type(within(sheet).getByRole('searchbox'), 'aurelia')
    await user.click(within(sheet).getByRole('checkbox', { name: /Aurelia Mahesti/ }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Nama di luar daftar pembina' }), 'anak, ')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Kelas Kecil/ })).toHaveTextContent('Aurelia MahestiAnak'))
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
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I', '2027-01-03'))
    await user.click(await screen.findByRole('button', { name: 'Salin jadwal' }))
    const sheet = await dialog('Salin ke 3 Januari 2027')
    expect(within(sheet).getByRole('combobox', { name: 'Dari tanggal' })).toHaveTextContent('27 Desember 2026')
    await choose(user, 'Dari tanggal', /20 Desember 2026/)
    await user.click(within(sheet).getByRole('button', { name: 'Salin' }))
    expect(await screen.findByText('21 tugas terisi')).toBeVisible()
    expect(await filled('Ibadah Reguler I', 'WL 1', '2027-01-03')).toEqual(await filled('Ibadah Reguler I', 'WL 1', '2026-12-20'))
    expect(await filled('Ibadah Reguler II', 'WL 1', '2027-01-03')).toEqual([])
  })

  it('JD-7 mengubah dress code, catatan, dan izin', async () => {
    const user = await server.openAs('superadmin', '/jadwal')
    await user.click(await screen.findByRole('button', { name: 'Ubah info' }))
    const sheet = await dialog('Minggu, 27 Desember 2026')
    await user.clear(within(sheet).getByRole('textbox', { name: 'Dress code' }))
    await user.type(within(sheet).getByRole('textbox', { name: 'Dress code' }), 'Pastel')
    await user.click(within(sheet).getByRole('checkbox', { name: 'Priskila Wardhana' }))
    await user.click(within(sheet).getByRole('checkbox', { name: 'Galuh Permadi' }))
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    const info = screen.getByRole('region', { name: 'Minggu, 27 Desember 2026' })
    await waitFor(() => expect(info).toHaveTextContent('Pastel'))
    expect(info).toHaveTextContent('Galuh Permadi')
    expect(info).not.toHaveTextContent('Priskila')
    expect(info).toHaveTextContent('Doa persiapan 30 menit')
  })

  // Alurnya paling panjang di sini, jadi waktunya dilonggarkan untuk laptop yang sedang lambat.
  it('JD-6 membuat hari khusus, mengubah formatnya, lalu menghapusnya', { timeout: 60_000 }, async () => {
    const user = await server.openAs('superadmin', '/jadwal/format')
    await user.click(await screen.findByRole('button', { name: 'Tambah hari khusus' }))
    const sheet = await dialog('Tambah Hari Khusus')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(within(sheet).getByText('Isi nama harinya dulu.')).toBeVisible()
    await user.type(within(sheet).getByRole('textbox', { name: 'Nama hari' }), 'Tahun Baru')
    await pickDate(user, 'Tanggal', '2027-01-01')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await screen.findByRole('heading', { name: 'Tahun Baru, Jumat, 1 Januari 2027' }, { timeout: 15_000 })
    expect(screen.queryByRole('button', { name: 'Salin jadwal' })).toBeNull()

    await user.click(screen.getByRole('link', { name: 'Ubah format Tahun Baru' }))
    await heading('Format Tahun Baru')
    await user.click(screen.getAllByRole('button', { name: 'Ubah ibadah' })[0]!)
    const edit = await dialog('Ubah Ibadah')
    await user.clear(within(edit).getByRole('textbox', { name: 'Nama ibadah' }))
    await user.type(within(edit).getByRole('textbox', { name: 'Nama ibadah' }), 'Ibadah Tahun Baru')
    await pickTime(user, 'Jam mulai', '10:00')
    await user.click(within(edit).getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Ibadah Tahun Baru, 10.00')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Hapus jadwal Tahun Baru' }))
    await user.click(within(await dialog('Hapus Jadwal Tahun Baru?')).getByRole('button', { name: 'Hapus jadwal Tahun Baru' }))
    await heading('Januari 2027')
    await waitFor(() => expect(screen.queryByRole('button', { name: /Tahun Baru/ })).toBeNull())
    expect(await server.query('select 1 from public.roster_blocks where special_date is not null')).toEqual([])
    expect(await idOf('Ibadah Reguler I')).toBeTruthy()
  })

  it('format mingguan: menambah, memindahkan, dan menghapus tugas', async () => {
    const user = await server.openAs('superadmin', '/jadwal/format')
    const block = (await screen.findByText('Ibadah Reguler VI, 18.30')).closest('details')!
    await user.click(within(block).getByRole('button', { name: 'Tambah tugas' }))
    const add = await dialog('Tambah Tugas')
    await user.type(within(add).getByRole('textbox', { name: 'Nama tugas' }), 'Fotografer')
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
    await user.click(within(await dialog('Ubah Tugas')).getByRole('button', { name: 'Hapus tugas' }))
    await user.click(within(await dialog('Hapus Fotografer?')).getByRole('button', { name: 'Hapus tugas' }))
    await waitFor(() => expect(tasks()).toHaveLength(3))
  })

  it('di layar lebar tampil satu bulan, dan kolom mana pun bisa langsung diisi', async () => {
    screenIs(true)
    const user = await server.openAs('superadmin', await at('Ibadah Reguler I'))
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Tugas', '6 DesBiru', '13 DesMerah putih', '20 DesBebas rapi', '27 DesColorful',
    ])
    await user.click(within(table).getByRole('button', { name: /^Kelas Kecil, 6 Des:/ }))
    const sheet = await dialog('Kelas Kecil')
    expect(sheet).toHaveTextContent('Ibadah Reguler I, Minggu, 6 Desember 2026')
    for (const box of within(sheet).getAllByRole<HTMLInputElement>('checkbox')) if (box.checked) await user.click(box)
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(within(table).getByRole('button', { name: /^Kelas Kecil, 6 Des:/ })).toHaveTextContent('Belum diisi'))
    expect(await filled('Ibadah Reguler I', 'Kelas Kecil', '2026-12-06')).toEqual([])
  })

  it('teks satu tanggal disalin untuk ditempel di grup, tanpa nomor HP', async () => {
    const user = await server.openAs('pembina', '/jadwal')
    const share = await screen.findByRole('button', { name: 'Bagikan' })
    await waitFor(() => expect(share).toBeEnabled())
    await user.click(share)
    await user.click(within(await dialog('Bagikan Jadwal')).getByRole('button', { name: 'Semua ibadah, 27 Desember 2026' }))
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
