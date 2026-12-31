import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { heading, startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const mdl = branch.features.serviceSchedule
const names = async () => (await screen.findAllByRole('link', { name: /Aurelia|Bramantyo|Cornelia|Galuh/ })).length

describe('Data pembina', () => {
  it('AK-7 pembina melihat daftar dan profil tanpa tombol ubah, dan layar isian tidak terbuka', async () => {
    const user = await server.openAs('pembina', '/pembina')
    await heading('Daftar Pembina')
    expect(await names()).toBeGreaterThan(2)
    expect(screen.queryByRole('link', { name: 'Tambah Pembina' })).toBeNull()
    await user.click(await screen.findByRole('link', { name: /^Bramantyo Wijana/ }))
    await heading('Bramantyo Wijana')
    expect(screen.queryByRole('link', { name: 'Ubah' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hapus Pembina' })).toBeNull()
    await server.openAs('pembina', '/pembina/baru')
    await heading('Daftar Pembina')
    expect(screen.queryByRole('textbox', { name: 'Nama' })).toBeNull()
  })

  it('PB-5 ulang tahun tidak tampil tersendiri, dan dicari lewat filter', async () => {
    await server.openAs('pembina', '/pembina')
    expect(await screen.findByText(/^\d+ pembina$/)).toBeInTheDocument()
    expect(screen.queryByText(/ulang tahun/i)).toBeNull()
    const [expected] = await server.query<{ n: number; total: number }>('select count(*) filter (where extract(month from birth_date) = 12)::int as n, count(*)::int as total from public.helpers')
    await server.openAs('pembina', '/pembina?bulan=12')
    expect(await screen.findByText(`${expected!.n} dari ${expected!.total} pembina`)).toBeInTheDocument()
  })

  it('mencari nama, tanpa tombol WhatsApp di daftar dan di profilnya', async () => {
    const user = await server.openAs('pembina', '/pembina')
    await user.type(await screen.findByRole('searchbox', { name: 'Cari nama pembina' }), 'galuh')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^1 dari \d+ pembina$/))
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
    await user.click(screen.getByRole('link', { name: /^Galuh Permadi/ }))
    await heading('Galuh Permadi')
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
  })

  it('PB-1 Super Admin menambah pembina, dengan pasukan hanya di MDL', async () => {
    const user = await server.openAs('superadmin', '/pembina/baru')
    await heading('Tambah Pembina')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(screen.getAllByText('Nama wajib diisi.').length).toBeGreaterThan(0)
    await user.type(screen.getByRole('textbox', { name: 'Nama' }), 'Kalista Wening')
    await user.type(screen.getByRole('textbox', { name: 'Nama Panggilan' }), 'kak lista')
    await user.type(screen.getByRole('textbox', { name: 'Nomor HP' }), '0812-3000-999')
    if (mdl) {
      await user.click(screen.getByRole('button', { name: 'Pasukan 2' }))
      // Yang sudah diketik ikut tersimpan walaupun tombol Tambah tidak ditekan.
      expect(screen.queryByRole('textbox', { name: 'Pasukan Lain' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Pasukan Lain' }))
      await user.type(screen.getByRole('textbox', { name: 'Pasukan Lain' }), 'Pasukan 7')
    } else expect(screen.queryByRole('group', { name: 'Pasukan' })).toBeNull()
    expect(screen.queryByRole('group', { name: /Tugas/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Kalista Wening')
    expect(await server.query("select nickname, mobile, birth_date, duties, teams, active from public.helpers where name = 'Kalista Wening'")).toEqual([
      { nickname: 'Lista', mobile: '08123000999', birth_date: null, duties: [], teams: mdl ? ['Pasukan 2', 'Pasukan 7'] : [], active: true },
    ])
    if (mdl) await waitFor(() => expect(screen.getByRole('region', { name: 'Pasukan' })).toHaveTextContent('Pasukan 2Ibadah Reguler II, 09.30Pasukan 7'))
    expect(within(screen.getByRole('main')).queryAllByRole('region').map((item) => item.getAttribute('aria-label'))).toEqual(
      mdl ? ['Jadwal Mendatang', 'Pasukan', 'Data Diri'] : ['Data Diri'],
    )
    await server.openAs('pembina', '/pembina')
    const row = (await screen.findByRole('link', { name: /^Kalista Wening ?Kak Lista/ })).closest('li')!
    expect(row.textContent!.includes('Pasukan 2Pasukan 7')).toBe(mdl)
  })

  it.runIf(mdl)('PB-7 koordinator dan wakil pasukan sama dengan pengurus ibadahnya, dan bisa disaring', async () => {
    const post = (service: string, name: string, role: string) => server.query('insert into public.report_posts (service_name, post, helper_id) select $1, $2, id from public.helpers where name = $3', [service, role, name])
    await post('Ibadah Reguler I', 'Mikhael Danuarta', 'koordinator')
    await post('Ibadah Reguler I', 'Cornelia Praba', 'wakil')
    const user = await server.openAs('pembina', '/pembina')
    // Mikhael anggota Pasukan 3 yang juga memimpin Pasukan 1.
    expect(await screen.findByRole('link', { name: /^Mikhael Danuarta ?Pembina ?Koordinator Pasukan 1 ?Pasukan 3$/ })).toBeInTheDocument()
    await user.click(within(screen.getByRole('group', { name: 'Pasukan' })).getByRole('button', { name: 'Pasukan 1' }))
    const panel = await screen.findByRole('region', { name: 'Ibadah Reguler I' })
    expect(panel).toHaveTextContent('Pasukan 1Ibadah Reguler I, 07.30KoordinatorMikhael DanuartaWakil KoordinatorCornelia PrabaPenggerakBelum ditunjuk')
    // Menunjuknya hanya untuk superadmin.
    expect(within(panel).queryByRole('button', { name: 'Atur Koordinator' })).toBeNull()
    expect(screen.queryByRole('link', { name: /^Galuh Permadi/ })).toBeNull()
    expect(screen.getByRole('link', { name: /^Mikhael Danuarta/ })).toBeInTheDocument()
  })

  it.runIf(mdl)('PB-7 status di pasukan diatur di data pembinanya, dan hilang kalau keluar dari pasukan itu', async () => {
    const [helper] = await server.query<{ id: string }>("select id from public.helpers where name = 'Galuh Permadi'")
    const posts = () => server.query('select service_name, post from public.report_posts where helper_id = $1', [helper!.id])
    await server.query("update public.helpers set teams = '{Pasukan 2}' where id = $1", [helper!.id])
    const user = await server.openAs('superadmin', `/pembina/${helper!.id}/ubah`)
    const status = await screen.findByRole('combobox', { name: 'Status di Pasukan 2' })
    expect(status).toHaveTextContent('Anggota')
    expect(screen.queryByText(/otomatis menjadi Super Admin/)).toBeNull()
    await user.click(status)
    await user.click(within(await screen.findByRole('dialog')).getByRole('option', { name: 'Koordinator' }))
    expect(screen.getByText('Koordinator dan wakilnya otomatis menjadi Super Admin.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Galuh Permadi')
    expect(await screen.findByText('Koordinator Pasukan 2')).toBeInTheDocument()
    expect(await posts()).toEqual([{ service_name: 'Ibadah Reguler II', post: 'koordinator' }])

    await user.click(screen.getByRole('link', { name: 'Ubah' }))
    await user.click(within(await screen.findByRole('group', { name: 'Pasukan' })).getByRole('button', { name: 'Pasukan 2' }))
    expect(screen.queryByRole('combobox', { name: 'Status di Pasukan 2' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Belum punya pasukan')).toBeInTheDocument()
    expect(await posts()).toEqual([])
  })

  it.runIf(mdl)('PB-8 status pelayanan, KOM, baptisan, dan COOL diisi Super Admin, dan bisa disaring', async () => {
    const [helper] = await server.query<{ id: string }>("select id from public.helpers where name = 'Galuh Permadi'")
    await server.query('delete from public.helper_faith where helper_id = $1', [helper!.id])
    const facts = async () => (await screen.findByRole('region', { name: 'Data Diri' })).textContent
    const user = await server.openAs('superadmin', `/pembina/${helper!.id}`)
    await heading('Galuh Permadi')
    expect(await facts()).toMatch(/Status PelayananPembinaKOMBelum diisiBaptisanBelum diisiCOOLBelum diisi$/)
    await user.click(screen.getByRole('link', { name: 'Ubah' }))
    const pick = async (label: string, hint: string, option: string) => {
      const box = await screen.findByRole('combobox', { name: label })
      expect(box).toHaveTextContent(hint)
      await user.click(box)
      await user.click(within(await screen.findByRole('dialog')).getByRole('option', { name: option }))
      expect(box).toHaveTextContent(option)
    }
    await pick('Status Pelayanan', 'Pembina', 'Asisten')
    await pick('KOM', 'Pilih KOM terakhir', 'Belum ikut KOM')
    await pick('Baptisan', 'Pilih sudah atau belum', 'Sudah dibaptis')
    await pick('COOL', 'Pilih COOL', 'COOL lain')
    await user.type(screen.getByRole('textbox', { name: 'Nama COOL' }), 'COOL Tangerang')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Galuh Permadi')
    await waitFor(async () => expect(await facts()).toMatch(/Status PelayananAsistenKOMBelum ikut KOMBaptisanSudah dibaptisCOOLCOOL Tangerang$/))
    expect(await server.query('select kom, baptized, cool from public.helper_faith where helper_id = $1', [helper!.id])).toEqual([{ kom: 'Belum', baptized: true, cool: 'COOL Tangerang' }])

    await server.openAs('superadmin', '/pembina?cool=COOL%20Tangerang')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^1 dari \d+ pembina$/))
    // Kakak lain melihat statusnya saja.
    await server.openAs('pembina', `/pembina/${helper!.id}`)
    await heading('Galuh Permadi')
    expect(await facts()).toMatch(/Status PelayananAsisten$/)
    const other = await server.openAs('pembina', '/pembina')
    expect(await screen.findByRole('link', { name: /^Galuh Permadi.*Asisten ?Pasukan 2$/ })).toBeInTheDocument()
    await other.click(await screen.findByRole('button', { name: 'Filter' }))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Status Pelayanan')).toBeInTheDocument()
    expect(sheet.queryByText('KOM')).toBeNull()
  })

  it('PB-1 pembina dicari dengan nama panggilannya, yang hanya ditulis kalau berbeda dari nama depannya', async () => {
    await server.query("update public.helpers set nickname = 'Gale' where name = 'Galuh Permadi'")
    await server.query("update public.helpers set nickname = 'Cornelia' where name = 'Cornelia Praba'")
    await server.query("update public.helpers set nickname = null where name = 'Bramantyo Wijana'")
    const user = await server.openAs('pembina', '/pembina')
    expect(await screen.findByRole('link', { name: /^Galuh Permadi ?Kak Gale/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Cornelia Praba/ })).not.toHaveTextContent('Kak')
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama pembina' }), 'kak gale')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^1 dari \d+ pembina$/))
    await user.click(screen.getByRole('link', { name: /^Galuh Permadi/ }))
    await heading('Galuh Permadi')
    expect(screen.getByRole('region', { name: 'Data Diri' })).toHaveTextContent('Nama PanggilanKak Gale')
    await server.openAs('pembina', '/pembina?panggilan=kosong')
    expect(await screen.findByRole('link', { name: /^Bramantyo Wijana/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Cornelia Praba/ })).toBeNull()
  })

  it('PB-2 nama yang sudah dipakai ditolak dengan penjelasan, isiannya tidak hilang', async () => {
    const user = await server.openAs('superadmin', '/pembina/baru')
    await user.type(await screen.findByRole('textbox', { name: 'Nama' }), 'galuh permadi')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Nama ini sudah dipakai pembina lain'))
    expect(screen.getByRole('textbox', { name: 'Nama' })).toHaveValue('Galuh Permadi')
  })

  it('PB-3 status aktif dimatikan lewat layar ubah', async () => {
    const [helper] = await server.query<{ id: string }>("select id from public.helpers where name = 'Galuh Permadi'")
    const user = await server.openAs('superadmin', `/pembina/${helper!.id}`)
    await user.click(await screen.findByRole('link', { name: 'Ubah' }))
    await user.click(await screen.findByRole('switch', { name: /Aktif Melayani/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Galuh Permadi')
    expect(await screen.findByText('Tidak aktif')).toBeVisible()
    expect(await server.query('select active from public.helpers where id = $1', [helper!.id])).toEqual([{ active: false }])
  })

  it('PB-4 yang pernah dijadwalkan tidak bisa dihapus, yang belum bisa', async () => {
    await server.query("insert into public.helpers (name) values ('Kalista Wening')")
    const open = async (name: string) => {
      const [helper] = await server.query<{ id: string }>('select id from public.helpers where name = $1', [name])
      const user = await server.openAs('superadmin', `/pembina/${helper!.id}`)
      await user.click(await screen.findByRole('button', { name: 'Hapus Pembina' }))
      const dialog = await screen.findByRole('dialog', { name: `Hapus ${name}?` })
      await user.click(within(dialog).getByRole('button', { name: 'Hapus Pembina' }))
      return dialog
    }
    if (mdl) {
      const dialog = within(await open('Galuh Permadi'))
      await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent('Matikan status aktifnya saja'))
    }
    await open('Kalista Wening')
    await heading('Daftar Pembina')
    expect(await server.query("select 1 from public.helpers where name = 'Kalista Wening'")).toEqual([])
  })

  it('nomor HP pembina tidak tersimpan di HP', async () => {
    const user = await server.openAs('pembina', '/pembina')
    await screen.findByRole('link', { name: /^Aurelia Mahesti/ })
    // Membuka daftar anak membuat data di HP ditulis ulang, saat data pembina masih ada di memori.
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Daftar Anak' }))
    await screen.findByRole('link', { name: /Abigail/ })
    await new Promise((done) => setTimeout(done, 1000))
    expect(JSON.stringify({ ...localStorage })).toContain('Abigail')
    expect(JSON.stringify({ ...localStorage })).not.toContain('0813000')
  })

  it.skipIf(mdl)('alamat jadwal pelayanan di Arcadia kembali ke halaman utama', async () => {
    await server.openAs('superadmin', '/jadwal')
    await screen.findByText('Ibadah Anak Pagi', undefined, { timeout: 3000 })
  })
})
