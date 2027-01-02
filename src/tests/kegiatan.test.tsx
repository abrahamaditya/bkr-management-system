import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, pickDate, pickTime, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const LIVE = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II'
const MAIN = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler I'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const button = (name: string | RegExp) => screen.findByRole('button', { name })

describe('Kegiatan', () => {
  const countServices = async () => (await server.query<{ n: number }>('select count(*)::int n from public.services'))[0]!.n

  it('KG-1 nama dan jam wajib, tanggal awalnya hari ini', async () => {
    const before = await countServices()
    const user = await server.openAs('pembina', '/kegiatan/baru')
    await user.click(await button('Simpan'))
    expect(screen.getByText('Pilih nama kegiatan dulu.')).toBeInTheDocument()
    expect(screen.getByText('Isi jam mulainya dulu.')).toBeInTheDocument()
    expect(screen.getByLabelText('Tanggal')).toHaveTextContent('Minggu, 27 Desember 2026')
    expect(await countServices()).toBe(before)
  })
  it.skipIf(isArcadia)('KG-3 jam terisi otomatis dan masih bisa diubah', async () => {
    const user = await server.openAs('pembina', '/kegiatan/baru')
    await user.click(await button('Ibadah Reguler VI'))
    expect(screen.getByLabelText('Jam Mulai')).toHaveTextContent('18.30')
    expect(screen.getByText('Absen dibuka 18.00 dan ditutup 20.15.')).toBeInTheDocument()
    await pickTime(user, 'Jam Mulai', '19:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: /^19\.00Ibadah Reguler VI/ })).toBeInTheDocument()
  })
  it('kegiatan baru tetap muncul walaupun daftarnya masih dimuat waktu disimpan', async () => {
    let arrive = () => {}
    server.hold = { match: '"p_list":"services"', until: new Promise<void>((done) => (arrive = done)), answered: true }
    const user = await server.openAs('pembina', '/kegiatan/baru')
    await user.click(await button('Menara Doa'))
    await pickTime(user, 'Jam Mulai', '19:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Kegiatan')
    server.hold = null
    arrive()
    expect(await screen.findByRole('link', { name: /^19\.00Menara Doa/ })).toBeInTheDocument()
  })
  it('kegiatan yang sudah ada di tanggal itu ditandai sebelum disimpan', async () => {
    const user = await server.openAs('pembina', '/kegiatan/baru')
    const main = await button(MAIN)
    await waitFor(() => expect(main).toHaveAccessibleDescription(/Sudah ada/))
    await user.click(main)
    const warning = () => screen.queryByText(new RegExp(`^${MAIN} sudah ada di tanggal ini, pukul \\d\\d\\.\\d\\d\\.$`))
    expect(warning()).toBeInTheDocument()
    await pickDate(user, 'Tanggal', '2026-12-30')
    expect(main).not.toHaveAccessibleDescription(/Sudah ada/)
    expect(warning()).toBeNull()
  })
  it('jam yang terisi otomatis tidak terbawa ke kegiatan yang jamnya tidak tetap', async () => {
    const user = await server.openAs('pembina', '/kegiatan/baru')
    await user.click(await button(MAIN))
    if (!isArcadia) {
      await user.click(await button('Menara Doa'))
      expect(screen.getByLabelText('Jam Mulai')).toHaveTextContent('Pilih jam')
    }
    // Jam yang dipilih sendiri tetap dipakai.
    await pickTime(user, 'Jam Mulai', '16:00')
    await user.click(await button('Lainnya'))
    expect(screen.getByLabelText('Jam Mulai')).toHaveTextContent('16.00')
  })
  it('KG-2 dan KG-10 nama sendiri, yang sama persis ditolak', async () => {
    const add = async () => {
      const user = await server.openAs('pembina', '/kegiatan/baru')
      await user.click(await button('Lainnya'))
      await user.type(screen.getByLabelText('Tulis Nama Kegiatan'), 'Natal Anak')
      await pickTime(user, 'Jam Mulai', '16:00')
      await user.click(screen.getByRole('button', { name: 'Simpan' }))
    }
    await add()
    expect(await screen.findByRole('link', { name: /^16\.00Natal Anak/ })).toBeInTheDocument()
    const count = await countServices()
    await add()
    expect(await screen.findByText('Kegiatan dengan nama, tanggal, dan jam ini sudah ada.')).toBeInTheDocument()
    expect(await countServices()).toBe(count)
  })
  it('disaring menurut nama dan bulan, lalu diurutkan dari yang paling ramai', async () => {
    const [expected] = await server.query<{ n: number; most: number }>(
      `select count(*)::int as n, max((select count(*)::int from public.attendance a where a.service_id = s.id)) as most from public.services s
       where name = $1 and service_date between '2026-11-01' and '2026-11-30'`,
      [MAIN],
    )
    const user = await server.openAs('pembina', '/kegiatan')
    await user.click(await button('Filter'))
    await user.click(screen.getByRole('combobox', { name: 'Nama Kegiatan' }))
    await user.click(screen.getByRole('option', { name: new RegExp(`^${MAIN} ?\\d+ data$`) }))
    await user.click(within(screen.getByRole('dialog', { name: 'Nama Kegiatan' })).getByRole('button', { name: 'Selesai' }))
    await user.click(screen.getByRole('combobox', { name: 'Bulan' }))
    await user.click(screen.getByRole('option', { name: /^November 2026/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Bulan' })).getByRole('button', { name: 'Selesai' }))
    await user.click(screen.getByRole('button', { name: `Lihat ${expected!.n} Kegiatan` }))

    const links = () => screen.getAllByRole('link', { name: new RegExp(`^(\\d\\d\\.\\d\\d)?${MAIN}`) })
    expect(links()).toHaveLength(expected!.n)
    await choose(user, 'Urutkan', 'Hadir paling banyak')
    expect(links()[0]).toHaveTextContent(`${expected!.most} anak hadir`)
    await user.click(screen.getByRole('button', { name: `Hapus filter Nama Kegiatan: ${MAIN}` }))
    expect(screen.queryByRole('button', { name: /^Hapus filter Nama/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Hapus filter Bulan: November 2026' })).toBeInTheDocument()
  })
  it('yang akan datang dimulai dari tanggal terdekat, dan sisanya dibuka sendiri', async () => {
    for (const [name, day] of [['Retret', '2027-01-10'], ['Paskah', '2027-01-03'], ['Kamp', '2027-01-03']])
      await server.query("insert into public.services (name, service_date, start_time) values ($1, $2, '10:00')", [name, day])
    const user = await server.openAs('pembina', '/kegiatan')
    const next = await screen.findByRole('region', { name: 'Berikutnya' })
    const dates = () => within(next).getAllByRole('heading', { level: 3 }).map((item) => item.textContent)
    expect(dates()).toEqual(['Minggu, 3 Januari 2027'])
    // Hari ini tetap paling atas, dan yang sudah lewat di bawah.
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent).slice(0, 3)).toEqual(['Hari Ini', 'Berikutnya', 'Desember 2026'])
    await user.click(within(next).getByRole('button', { name: 'Lihat 1 Kegiatan Lainnya' }))
    expect(dates()).toEqual(['Minggu, 3 Januari 2027', 'Minggu, 10 Januari 2027'])
    await user.type(screen.getByRole('searchbox'), 'retret')
    expect(await screen.findByRole('link', { name: /^10\.00 ?Retret/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Kegiatan Lainnya$/ })).toBeNull()
  })
  it.skipIf(isArcadia)('KG-11 kehadiran yang tidak lengkap diberi tanda, tertulis di daftarnya, dan bisa disaring', async () => {
    const id = await server.serviceId(MAIN, '2026-12-13')
    const user = await server.openAs('pembina', `/kegiatan/${id}/ubah`)
    await user.click(await screen.findByRole('switch', { name: /^Kehadiran Tidak Lengkap/ }))
    await user.click(await button('Simpan'))
    await heading('Kegiatan')
    await user.click(await button('Filter'))
    await user.click(within(screen.getByRole('group', { name: 'Kehadiran' })).getByRole('button', { name: /^Tidak lengkap/ }))
    await user.click(screen.getByRole('button', { name: 'Lihat 1 Kegiatan' }))
    expect(screen.getByRole('link', { name: new RegExp(`^(\\d\\d\\.\\d\\d ?)?${MAIN}`) })).toHaveTextContent(/anak hadir, tidak lengkap$/)
  })
  it.skipIf(isArcadia)('KG-13 hanya Super Admin yang bisa menggabungkan kegiatan, dengan konfirmasi, memindahkan absen, dan menutup absen asal', async () => {
    const source = await server.serviceId('English Service II', '2026-12-27')
    const target = await server.serviceId('Ibadah Reguler II', '2026-12-27')
    const beforeTarget = (await server.query<{ n: number }>('select count(*)::int n from public.attendance where service_id = $1', [target]))[0]!.n
    await server.query("insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, 'KZTR-4821', 'Manual', '2026-12-27 09:10+07') on conflict do nothing", [source])
    const beforeSource = (await server.query<{ n: number }>('select count(*)::int n from public.attendance where service_id = $1', [source]))[0]!.n

    // Pembina biasa tidak melihat saklar penggabungan.
    await server.openAs('pembina', `/kegiatan/${source}/ubah`)
    await button('Simpan')
    expect(screen.queryByRole('switch', { name: /^Digabung ke Kegiatan Lain/ })).toBeNull()

    // Super Admin bisa menggabungkan lewat dialog konfirmasi.
    const user = await server.openAs('superadmin', `/kegiatan/${source}/ubah`)
    await user.click(await screen.findByRole('switch', { name: /^Digabung ke Kegiatan Lain/ }))
    await user.click(screen.getByRole('combobox', { name: 'Kegiatan Tujuan' }))
    await user.click(screen.getByRole('option', { name: /^Ibadah Reguler II(?!I)/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    const dialog = within(screen.getByRole('dialog', { name: 'Gabungkan English Service II?' }))
    expect(dialog.getByText(/dipindahkan ke Ibadah Reguler II/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Gabungkan Kegiatan' }))
    await heading('Kegiatan')

    // Kehadiran asal pindah ke tujuan, dan absen asal ditutup.
    const afterSource = (await server.query<{ n: number }>('select count(*)::int n from public.attendance where service_id = $1', [source]))[0]!.n
    const afterTarget = (await server.query<{ n: number }>('select count(*)::int n from public.attendance where service_id = $1', [target]))[0]!.n
    expect(afterSource).toBe(0)
    expect(afterTarget).toBeGreaterThanOrEqual(beforeTarget)
    expect(beforeSource).toBeGreaterThan(0)

    await server.openAs('pembina', `/absen/${source}`)
    expect(await screen.findByText('Digabung ke Ibadah Reguler II. Kehadiran dicatat di sana.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buka Kegiatan Tujuan' })).toHaveAttribute('href', `/absen/${target}`)
  })
  it.runIf(isArcadia)('KG-11 tidak ada di Arcadia', async () => {
    const id = await server.serviceId(MAIN, '2026-12-13')
    await server.openAs('superadmin', `/kegiatan/${id}/ubah`)
    await screen.findByLabelText('Jam Mulai')
    expect(screen.queryByRole('switch')).toBeNull()
  })
  it('KG-7 mengubah jam', async () => {
    const user = await server.openAs('pembina', `/kegiatan/${await server.serviceId(LIVE)}/ubah`)
    await screen.findByLabelText('Jam Mulai')
    await pickTime(user, 'Jam Mulai', '10:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: new RegExp(`^10\\.00${LIVE}`) })).toBeInTheDocument()
  })
  it.runIf(isArcadia)('PO-4 memberi tahu kalau poin akan pindah kategori', async () => {
    const user = await server.openAs('pembina', `/kegiatan/${await server.serviceId(LIVE)}/ubah`)
    await user.click(await button('Menara Doa'))
    expect(screen.getByText('10 poin dari 4 anak yang hadir akan pindah ke Menara Doa.')).toBeInTheDocument()
  })
  it('AK-5 dan KG-8 hanya Super Admin yang menghapus, dengan jumlah absen yang hilang', async () => {
    const id = await server.serviceId(LIVE)
    await server.openAs('pembina', `/kegiatan/${id}/ubah`)
    await button('Simpan')
    expect(screen.queryByRole('button', { name: 'Hapus Kegiatan' })).not.toBeInTheDocument()

    const user = await server.openAs('superadmin', `/kegiatan/${id}/ubah`)
    await user.click(await button('Hapus Kegiatan'))
    const dialog = within(screen.getByRole('dialog', { name: `Hapus ${LIVE}?` }))
    expect(
      dialog.getByText(
        `Absen ${isArcadia ? '4 anak ikut terhapus, dan poin mereka masing-masing berkurang 10' : '2 anak ikut terhapus'}. Data yang dihapus tidak bisa dikembalikan.`,
      ),
    ).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Hapus Kegiatan' }))
    expect(await heading('Kegiatan')).toBeInTheDocument()
    expect(await server.query('select 1 from public.services where id = $1', [id])).toEqual([])
  })
  it.runIf(isArcadia)('PR-4 kegiatan di periode yang sudah ditutup tidak bisa diubah', async () => {
    const user = await server.openAs('superadmin', '/kegiatan')
    await screen.findByRole('link', { name: /^Ubah Menara Doa/ })
    await choose(user, 'Pilih Periode', '2025-26')
    expect(await screen.findAllByLabelText('Periode sudah ditutup')).not.toHaveLength(0)
    expect(screen.queryByRole('link', { name: /^Ubah/ })).not.toBeInTheDocument()
    await server.openAs('superadmin', `/kegiatan/${await server.serviceId(MAIN, '2025-11-09')}/ubah`)
    expect(await screen.findByText(/^Kegiatan ini milik periode 2025-26/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
  })
})
