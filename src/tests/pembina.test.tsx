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
    expect(screen.queryByRole('link', { name: 'Tambah pembina' })).toBeNull()
    await user.click(await screen.findByRole('link', { name: /^Bramantyo Wijana/ }))
    await heading('Bramantyo Wijana')
    expect(screen.queryByRole('link', { name: 'Ubah' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hapus pembina' })).toBeNull()
    await server.openAs('pembina', '/pembina/baru')
    await heading('Daftar Pembina')
    expect(screen.queryByRole('textbox', { name: 'Nama' })).toBeNull()
  })

  it('PB-5 mencari nama, ulang tahun bulan ini, dan tautan WhatsApp', async () => {
    const user = await server.openAs('pembina', '/pembina')
    const birthdays = await screen.findByRole('region', { name: 'Ulang Tahun di Bulan Desember' })
    const [expected] = await server.query<{ n: number }>("select count(*)::int as n from public.helpers where active and extract(month from birth_date) = 12")
    expect(within(birthdays).getAllByRole('listitem')).toHaveLength(expected!.n)
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama pembina' }), 'galuh')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^1 dari \d+ pembina$/))
    expect(screen.getByRole('link', { name: /WhatsApp.*Galuh Permadi/ })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/62813/))
  })

  it('PB-1 superadmin menambah pembina, dengan pasukan dan tugas hanya di MDL', async () => {
    const user = await server.openAs('superadmin', '/pembina/baru')
    await heading('Tambah Pembina')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(screen.getAllByText('Nama wajib diisi.').length).toBeGreaterThan(0)
    await user.type(screen.getByRole('textbox', { name: 'Nama' }), 'Kalista Wening')
    await user.type(screen.getByRole('textbox', { name: 'Nomor HP' }), '0812-3000-999')
    if (mdl) {
      await user.click(screen.getByRole('button', { name: 'Pasukan 2' }))
      await user.click(screen.getByRole('button', { name: 'WL' }))
      // Yang sudah diketik ikut tersimpan walaupun tombol Tambah tidak ditekan.
      await user.type(screen.getByRole('textbox', { name: 'Tulis nama tugas' }), 'Fotografer')
    } else expect(screen.queryByRole('group', { name: /Pasukan|Tugas/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Kalista Wening')
    expect(await server.query("select mobile, birth_date, duties, teams, active from public.helpers where name = 'Kalista Wening'")).toEqual([
      { mobile: '08123000999', birth_date: null, duties: mdl ? ['WL', 'Fotografer'] : [], teams: mdl ? ['Pasukan 2'] : [], active: true },
    ])
    if (mdl) expect(screen.getByRole('region', { name: 'Tugas yang Bisa Diisi' })).toHaveTextContent('Fotografer')
    expect(within(screen.getByRole('main')).queryAllByRole('region').map((item) => item.getAttribute('aria-label'))).toEqual(
      mdl ? ['Jadwal Mendatang', 'Tugas yang Bisa Diisi', 'Data Diri'] : ['Data Diri'],
    )
    await server.openAs('pembina', '/pembina')
    expect((await screen.findByRole('link', { name: /^Kalista Wening/ })).textContent).toBe(mdl ? 'KWKalista WeningWL, Fotografer' : 'KWKalista Wening')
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
    await user.click(await screen.findByRole('switch', { name: /Aktif melayani/ }))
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
      await user.click(await screen.findByRole('button', { name: 'Hapus pembina' }))
      const dialog = await screen.findByRole('dialog', { name: `Hapus ${name}?` })
      await user.click(within(dialog).getByRole('button', { name: 'Hapus pembina' }))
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
