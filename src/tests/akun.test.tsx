import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { heading, sampleAccount, startServer, type TestServer } from '../test/app'

const hasRoster = branch.features.serviceSchedule
const [PEMBINA, SUPERADMIN, PENDING, NEW] = [sampleAccount('pembina'), sampleAccount('superadmin'), sampleAccount('menunggu'), sampleAccount('baru')]
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const stored = async (id: string) =>
  (await server.query('select p.status, p.role, h.name as helper from public.profiles p left join public.helpers h on h.id = p.helper_id where p.user_id = $1', [id]))[0]
const group = (name: string) => screen.findByRole('region', { name })
const register = (nickname = 'Nia', name = NEW.name) =>
  server.query("insert into public.profiles (user_id, full_name, nickname, birth_date, address) values ($1, $2, $3, '1999-08-17', 'Jl. Contoh No. 7')", [NEW.id, name, nickname])

describe('AK-10 Akun dan Peran', () => {
  it('hanya terbuka untuk Super Admin', async () => {
    await server.openAs('pembina', '/akun')
    await heading('Shalom, Kak Aurel!')
    expect(screen.queryByRole('link', { name: /Akun dan Peran|menunggu disetujui/ })).toBeNull()
    await server.openAs('pembina', `/akun/${SUPERADMIN.id}`)
    await heading('Shalom, Kak Aurel!')
    expect(server.calls.some((call) => call.includes('account_list'))).toBe(false)
  })
  it('Super Admin diberi tahu di halaman utama dan di menu', async () => {
    const user = await server.openAs('superadmin', '/')
    await user.click(await screen.findByRole('link', { name: '1 akun menunggu disetujui' }))
    expect(within(await group('Menunggu Disetujui (1)')).getByRole('link')).toHaveTextContent(`${PENDING.name}Mendaftar 26 Desember 2026`)
    expect(within(await group('Super Admin (1)')).getByRole('link')).toHaveTextContent('Akun Kakak sendiri')
    expect(within(await group('Kakak Pembina (1)')).getByRole('link')).toHaveTextContent('Aurelia MahestiKak Aurel')
    await user.type(screen.getByRole('searchbox'), 'aurel')
    expect(screen.queryByRole('region', { name: /^Menunggu/ })).toBeNull()
    await server.openAs('superadmin', '/')
    expect(await screen.findByRole('link', { name: 'Akun dan Peran1' })).toBeInTheDocument()
  })
  it('PB-6 menyetujui dengan data pembina yang namanya sama sudah terpilih', async () => {
    const user = await server.openAs('superadmin', `/akun/${PENDING.id}`)
    const bio = await screen.findByRole('region', { name: 'Data Diri' })
    expect(bio).toHaveTextContent('Jl. Contoh No. 40, Tangerang')
    expect(bio).toHaveTextContent(PENDING.email)
    expect(await screen.findByRole('combobox', { name: 'Data Pembina' })).toHaveTextContent(PENDING.name)
    await user.click(screen.getByRole('combobox', { name: 'Data Pembina' }))
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(PENDING.name)
    expect(screen.queryByRole('option', { name: new RegExp(PEMBINA.name) })).toBeNull()
    await user.click(screen.getByRole('option', { selected: true }))
    expect(screen.getByRole('radio', { name: /^Kakak Pembina/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Setujui' }))
    expect(await screen.findByText('Kak Jess sudah bisa masuk')).toBeInTheDocument()
    expect(await stored(PENDING.id)).toEqual({ status: 'aktif', role: 'pembina', helper: PENDING.name })
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Menunggu/ })).toBeNull())
  })
  it('PB-6 kakak yang belum ada di data pembina dibuatkan data baru', async () => {
    await register()
    const user = await server.openAs('superadmin', `/akun/${NEW.id}`)
    expect(await screen.findByRole('combobox', { name: 'Data Pembina' })).toHaveTextContent('Buat data pembina baru')
    const name = screen.getByLabelText('Nama di Data Pembina')
    expect(name).toHaveValue('Nia')
    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Setujui' }))
    expect(screen.getAllByText('Nama wajib diisi.').length).toBeGreaterThan(0)
    await user.type(name, 'Priskila')
    await user.click(screen.getByRole('radio', { name: /^Super Admin/ }))
    await user.click(screen.getByRole('button', { name: 'Setujui' }))
    await screen.findByText('Kak Nia sudah bisa masuk')
    expect(await stored(NEW.id)).toEqual({ status: 'aktif', role: 'superadmin', helper: 'Priskila' })
  })
  it('PB-6 nama yang hanya mirip harus dipilih sendiri oleh Super Admin', async () => {
    await register('Hana', 'Hanania Putri')
    const user = await server.openAs('superadmin', `/akun/${NEW.id}`)
    expect(await screen.findByRole('combobox', { name: 'Data Pembina' })).toHaveTextContent('Pilih')
    expect(screen.getByText(/^Ada nama yang mirip: Hanania Sudarma\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Setujui' }))
    expect(screen.getAllByText('Pilih data pembinanya dulu.').length).toBeGreaterThan(0)
    expect(await stored(NEW.id)).toMatchObject({ status: 'menunggu' })
  })
  it('AK-11 menolak pendaftaran, lalu membukanya lagi', async () => {
    const user = await server.openAs('superadmin', `/akun/${PENDING.id}`)
    await user.click(await screen.findByRole('button', { name: 'Tolak' }))
    await user.click(within(screen.getByRole('dialog', { name: `Tolak Pendaftaran ${PENDING.name}?` })).getByRole('button', { name: 'Tolak' }))
    await screen.findByText('Pendaftaran ditolak')
    expect(await stored(PENDING.id)).toMatchObject({ status: 'nonaktif' })
    await user.click(within(await group('Tidak Aktif (1)')).getByRole('link'))
    await user.click(await screen.findByRole('button', { name: 'Aktifkan Lagi' }))
    expect(await screen.findByRole('button', { name: 'Setujui' })).toBeInTheDocument()
    expect(await stored(PENDING.id)).toMatchObject({ status: 'menunggu' })
  })
  it('AK-10 menjadikan Super Admin, dan perannya langsung terasa di akun itu', async () => {
    const user = await server.openAs('superadmin', `/akun/${PEMBINA.id}`)
    const save = await screen.findByRole('button', { name: 'Simpan' })
    expect(save).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /^Super Admin/ }))
    await user.click(save)
    expect(await group('Super Admin (2)')).toBeInTheDocument()
    expect(await stored(PEMBINA.id)).toEqual({ status: 'aktif', role: 'superadmin', helper: PEMBINA.name })
    await server.openAs('pembina', '/')
    expect(await screen.findByRole('link', { name: /^Akun dan Peran/ })).toBeInTheDocument()
  })
  it('AK-14 peran sendiri terkunci, akun sendiri tidak bisa dinonaktifkan, tetapi tetap bisa dihubungkan atau dibuatkan data pembina', async () => {
    await server.query('update public.profiles set helper_id = null where user_id = $1', [SUPERADMIN.id])
    const user = await server.openAs('superadmin', `/akun/${SUPERADMIN.id}`)
    await screen.findByText('Peran akun sendiri hanya bisa diubah Super Admin lain.')
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Nonaktifkan Akun' })).toBeNull()
    // Data pembina yang namanya cocok langsung terpilih dan bisa disimpan untuk akun Super Admin sendiri.
    expect(screen.getByRole('combobox', { name: 'Data Pembina' })).toHaveTextContent(SUPERADMIN.name)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Akun dan Peran')
    expect(await stored(SUPERADMIN.id)).toEqual({ status: 'aktif', role: 'superadmin', helper: SUPERADMIN.name })
  })
  it('PB-6 Super Admin memilih field mana yang diperbarui dari data akun ke data pembina', async () => {
    await server.query(
      "update public.profiles set full_name = 'Aurelia Mahesti Putri', nickname = 'Lia', birth_date = '1998-05-12' where user_id = $1",
      [PEMBINA.id],
    )
    const user = await server.openAs('superadmin', `/akun/${PEMBINA.id}`)
    expect(await screen.findByText('Perbarui Data Pembina dari Akun?')).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Simpan' })
    // Semua kolom pembina sudah terisi, jadi default-nya tidak menimpa sampai dicentang.
    expect(save).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: /^Nama Panggilan/ }))
    expect(save).toBeEnabled()
    await user.click(save)
    await heading('Akun dan Peran')
    const [updated] = await server.query<{ name: string; nickname: string; birth_date: string }>(
      'select h.name, h.nickname, h.birth_date::text from public.profiles p join public.helpers h on h.id = p.helper_id where p.user_id = $1',
      [PEMBINA.id],
    )
    expect(updated?.name).toBe(PEMBINA.name)
    expect(updated?.nickname).toBe('Lia')
    expect(updated?.birth_date).not.toBe('1998-05-12')
  })
  it('AK-11 menonaktifkan akun mengeluarkan pemiliknya', async () => {
    const user = await server.openAs('superadmin', `/akun/${PEMBINA.id}`)
    await user.click(await screen.findByRole('button', { name: 'Nonaktifkan Akun' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nonaktifkan Akun' }))
    await screen.findByText('Akun dinonaktifkan')
    await server.openAs('pembina', '/')
    expect(await heading('Akun ini tidak aktif')).toBeInTheDocument()
    expect(Object.keys(localStorage)).toEqual([`bkr-${branch.id}-sesi`])
  })
})

describe('JD-10 Jadwal Saya', () => {
  it.runIf(!hasRoster)('tidak ada di Arcadia', async () => {
    await server.openAs('pembina', '/jadwal-saya')
    await heading('Shalom, Kak Aurel!')
    expect(screen.queryByRole('link', { name: 'Jadwal Saya' })).toBeNull()
    await server.openAs('pembina', '/kegiatan')
    await heading('Kegiatan')
    expect(screen.queryByRole('button', { name: 'Jadwal Saya' })).toBeNull()
  })
  it.runIf(hasRoster).each(['pembina', 'superadmin'] as const)('%s melihat tugasnya sendiri', async (role) => {
    const { name } = sampleAccount(role)
    const expected = await server.query<{ task: string }>(
      `select r.name as task from public.roster_entries e join public.roster_rows r on r.id = e.row_id join public.roster_blocks b on b.id = r.block_id
       join public.helpers h on h.id = e.helper_id where h.name = $1 and e.day >= '2026-12-27' and exists (select 1 from public.roster_publications p where p.month = date_trunc('month', e.day)) order by e.day, b.start_time, b.position, r.position`,
      [name],
    )
    expect(expected.length).toBeGreaterThan(0)
    const user = await server.openAs(role, '/')
    await heading(/^Shalom/)
    await user.click(within(screen.getByRole('navigation', { name: 'Menu utama' })).getByRole('link', { name: 'Jadwal Saya' }))
    await heading('Jadwal Saya')
    await heading('Minggu, 27 Desember 2026')
    const tasks = screen.getAllByRole('heading', { level: 3 }).flatMap((title) => within(title.closest('section')!).getAllByRole('listitem').map((item) => item.querySelector('span > span')!.textContent))
    expect(tasks).toEqual(expected.map((item) => item.task))
    expect(screen.getByText('Hari ini')).toBeInTheDocument()
    expect(screen.getByText('Colorful')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Lihat Jadwal Semua Kakak' }))
    expect(await heading('Jadwal Pelayanan')).toBeInTheDocument()
  })
  it.runIf(hasRoster)('hari mendatang urut, lengkap dengan sisa hari dan izinnya', async () => {
    await server.query("delete from public.roster_entries where day >= '2026-12-27'")
    await server.publishRoster('2027-01')
    await server.query("insert into public.helper_leaves (helper_id, day) select helper_id, '2026-12-28' from public.profiles where user_id = $1", [PEMBINA.id])
    await server.query(
      `insert into public.roster_entries (row_id, day, helper_id) select r.id, '2027-01-03', p.helper_id from public.roster_rows r
       join public.roster_blocks b on b.id = r.block_id, public.profiles p where b.name = 'Ibadah Reguler II' and r.name = 'WL 1' and p.user_id = $1`,
      [PEMBINA.id],
    )
    await server.openAs('pembina', '/jadwal-saya')
    await heading('Senin, 28 Desember 2026')
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.closest('li')!.textContent)).toEqual([
      'Senin, 28 Desember 2026BesokKakak tercatat izin di tanggal ini.',
      'Minggu, 3 Januari 20277 hari lagi09.30Ibadah Reguler IIDoa persiapan 09.00WL 1Memimpin pujian penyembahan',
    ])
  })
  it.runIf(hasRoster)('menjelaskan kalau jadwalnya kosong atau akunnya belum dihubungkan', async () => {
    await server.query('delete from public.roster_entries')
    await server.openAs('pembina', '/jadwal-saya')
    await heading('Belum ada jadwal untuk Kakak')
    await server.query('update public.profiles set helper_id = null')
    await server.openAs('pembina', '/jadwal-saya')
    await heading('Akun ini belum dihubungkan ke data pembina')
    const user = await server.openAs('superadmin', '/jadwal-saya')
    await user.click(await screen.findByRole('link', { name: 'Hubungkan Akun' }))
    expect(await heading(SUPERADMIN.name)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await heading('Akun dan Peran')).toBeInTheDocument()
    expect(await stored(SUPERADMIN.id)).toEqual({ status: 'aktif', role: 'superadmin', helper: SUPERADMIN.name })
  })
})
