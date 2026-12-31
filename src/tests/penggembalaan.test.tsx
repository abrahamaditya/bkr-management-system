import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const mdl = branch.features.shepherding
const helperId = async (name: string) => (await server.query<{ id: string }>('select id from public.helpers where name = $1', [name]))[0]!.id
const flockOf = async (name: string) =>
  (await server.query<{ name: string }>(
    'select k.name from public.shepherds f join public.kids k on k.id = f.kid_id join public.helpers h on h.id = f.helper_id where h.name = $1 order by 1', [name],
  )).map((row) => row.name)
const listed = async () => within(await screen.findByRole('region', { name: 'Daftar Anak' })).getAllByRole('listitem')

describe.skipIf(mdl)('Arcadia', () => {
  it('GB-2 tidak punya menu, halaman, dan kartu Gembala', async () => {
    await server.openAs('superadmin', '/')
    await heading('Shalom, Kak Galuh!')
    expect(screen.queryByRole('link', { name: 'Penggembalaan' })).toBeNull()
    for (const path of ['/penggembalaan', `/penggembalaan/${await helperId('Aurelia Mahesti')}`, `/penggembalaan/${await helperId('Aurelia Mahesti')}/atur`]) {
      await server.openAs('superadmin', path)
      expect(await heading('Shalom, Kak Galuh!')).toBeInTheDocument()
    }
    await server.openAs('superadmin', '/anak/KZTR-4821')
    await heading('Abigail Wiryawan')
    expect(screen.queryByRole('region', { name: 'Gembala' })).toBeNull()
    expect(server.calls.some((call) => /flock|shepherd/.test(call))).toBe(false)
  })
})

describe.runIf(mdl)('Menu Penggembalaan', () => {
  it('GB-3 kakak pembina melihat anaknya sendiri, tanpa ringkasan kakak lain', async () => {
    const user = await server.openAs('pembina', '/')
    await user.click(await screen.findByRole('link', { name: 'Penggembalaan' }))
    await heading('Penggembalaan')
    const kids = await listed()
    expect(kids.map((kid) => kid.textContent)).toEqual([
      expect.stringContaining('Abigail Wiryawan'), expect.stringContaining('Benaya Kurnia'), expect.stringContaining('Eunike Halim'),
      expect.stringContaining('Kezia Gunardi'), expect.stringContaining('Olivia Hartanto'),
    ])
    expect(kids[0]).toHaveTextContent('8 tahun')
    expect(kids[0]).toHaveTextContent(/Hadir [\d,]+% \(\d+ dari 14 hari\)/)
    expect(kids[0]).toHaveTextContent('Biasa ikut Ibadah Reguler I, 07.30')
    // GB-5: semua tahun dihitung, jadi tidak ada pilihan tahun.
    expect(screen.getByText('Dihitung sejak setiap anak terdaftar, sampai 20 Desember 2026.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Pilih Tahun' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Buka WhatsApp untuk Abigail Wiryawan' })).toHaveAttribute('href', 'https://wa.me/628120001000')
    expect(screen.queryByRole('group', { name: 'Pilih tampilan' })).toBeNull()
    expect(server.calls.some((call) => /flock_overview|helper_flock|shepherd_list/.test(call))).toBe(false)
    // Nomor HP orang tua tidak ikut tersimpan di HP.
    expect(JSON.stringify({ ...localStorage })).not.toContain('08120001000')
  })
  it('GB-3 alamat milik Super Admin kembali ke daftar sendiri', async () => {
    const other = await helperId('Bramantyo Wijana')
    for (const path of [`/penggembalaan/${other}`, `/penggembalaan/${other}/atur`, '/penggembalaan?lihat=semua']) {
      await server.openAs('pembina', path)
      await heading('Penggembalaan')
      expect(await listed()).toHaveLength(5)
    }
    await server.openAs('pembina', '/anak/KZTR-4821')
    await heading('Abigail Wiryawan')
    expect(screen.queryByRole('region', { name: 'Gembala' })).toBeNull()
  })
  it('GB-3 akun tanpa data pembina dan kakak yang belum diberi anak', async () => {
    await server.query('delete from public.shepherds')
    await server.openAs('pembina', '/penggembalaan')
    await heading('Belum ada anak yang Kakak gembalakan')
    await server.query('update public.profiles set helper_id = null')
    await server.openAs('pembina', '/penggembalaan')
    await heading('Akun ini belum dihubungkan ke data pembina')
    expect(screen.queryByRole('link', { name: 'Hubungkan Akun' })).toBeNull()
    await server.openAs('superadmin', '/penggembalaan')
    expect(await screen.findByRole('link', { name: 'Hubungkan Akun' })).toHaveAttribute('href', '/akun')
  })
})

describe.runIf(mdl)('Ringkasan Super Admin', () => {
  it('GB-4 Super Admin melihat anaknya sendiri dan angka semua kakak', async () => {
    const user = await server.openAs('superadmin', '/penggembalaan')
    expect((await listed()).map((kid) => kid.textContent)).toEqual([
      expect.stringContaining('Filemon Adiputra'), expect.stringContaining('Ivana Setiabudi'), expect.stringContaining('Petra Nugraha'),
    ])
    await user.click(screen.getByRole('button', { name: 'Semua Kakak' }))
    const busy = await screen.findByRole('region', { name: '5 Kakak Menggembalakan' })
    expect(screen.getByText('18 dari 20 anak sudah punya gembala')).toBeInTheDocument()
    expect(within(busy).getAllByRole('link').map((link) => link.getAttribute('href'))).toHaveLength(5)
    const aurel = within(busy).getByRole('link', { name: /Aurelia Mahesti/ })
    // 8, 10, 7, 8, dan 7 tahun.
    expect(aurel).toHaveTextContent('Anak5Rata-rata umur8 tahun')
    expect(aurel).toHaveTextContent('Rata-rata jam07.30')
    expect(aurel).toHaveTextContent('Paling seringIbadah Reguler I, 07.30')
    expect(aurel).toHaveTextContent('Ibadah per hari1 kali')
    expect(aurel).toHaveTextContent(/Kehadiran[\d,]+%/)
    expect(within(busy).getByRole('link', { name: /Lavinia Setyadi/ })).toHaveTextContent('Tidak aktif')

    await user.click(screen.getByText('2 anak belum punya gembala'))
    expect(screen.getByRole('link', { name: 'Theo Marcellino' })).toHaveAttribute('href', '/anak/THEO-0001')
    await user.type(screen.getByRole('searchbox', { name: 'Cari nama pembina' }), 'cornelia')
    await user.click(await screen.findByRole('link', { name: /Cornelia Praba/ }))
    await heading('Cornelia Praba')
    expect(screen.getByText('Rata-rata umur, dari 5 anak')).toBeInTheDocument()
    const services = screen.getByRole('region', { name: 'Ibadah yang Dihadiri' })
    expect(within(services).getAllByRole('listitem')).toHaveLength(1)
    expect(services).toHaveTextContent('Ibadah Reguler I, 07.30')
    expect(screen.queryByRole('combobox', { name: 'Pilih Tahun' })).toBeNull()
    expect(await listed()).toHaveLength(6)
  })
})

describe.runIf(mdl)('Membagi anak', () => {
  it('GB-1 menambah, memindahkan, dan melepas anak dalam satu kali simpan', async () => {
    const user = await server.openAs('superadmin', `/penggembalaan/${await helperId('Bramantyo Wijana')}`)
    await user.click(await screen.findByRole('link', { name: 'Atur Anak' }))
    await heading('Atur Anak Bramantyo Wijana')
    const save = await screen.findByRole('button', { name: 'Simpan' })
    expect(save).toBeDisabled()
    // Dimulai dari anak yang belum punya gembala.
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    await user.click(screen.getByRole('checkbox', { name: /Theo Marcellino/ }))
    await user.click(screen.getByRole('button', { name: 'Semua anak (20)' }))
    await user.type(screen.getByRole('searchbox', { name: /Cari/ }), 'abigail')
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
    expect(screen.getByRole('checkbox', { name: /Abigail Wiryawan/ })).toHaveAccessibleName(expect.stringContaining('digembalakan Aurelia Mahesti'))
    await user.click(screen.getByRole('checkbox', { name: /Abigail Wiryawan/ }))
    await user.clear(screen.getByRole('searchbox', { name: /Cari/ }))
    await user.click(screen.getByRole('button', { name: 'Dipilih (5)' }))
    await user.click(screen.getByRole('checkbox', { name: /Dominic Suryanto/ }))
    // Yang baru dilepas masih ada di daftar supaya bisa dibatalkan.
    expect(screen.getByRole('checkbox', { name: /Dominic Suryanto/ })).not.toBeChecked()
    expect(screen.getByText(/2 anak ditambahkan, 1 anak dilepas/)).toBeInTheDocument()
    expect(screen.getByText('Abigail Wiryawan pindah dari Aurelia Mahesti')).toBeInTheDocument()
    await user.click(save)
    await heading('Bramantyo Wijana')
    expect(await flockOf('Bramantyo Wijana')).toEqual(['Abigail Wiryawan', 'Leonard Santika', 'Rachel Budiman', 'Theo Marcellino'])
    expect(await flockOf('Aurelia Mahesti')).not.toContain('Abigail Wiryawan')
    await waitFor(async () => expect(await listed()).toHaveLength(4))
  })
  it('GB-1 pembagian yang dibuat Super Admin lain sementara itu tidak tertimpa', async () => {
    const id = await helperId('Bramantyo Wijana')
    const user = await server.openAs('superadmin', `/penggembalaan/${id}/atur`)
    await user.click(await screen.findByRole('checkbox', { name: /Theo Marcellino/ }))
    await server.query("update public.shepherds set helper_id = $1 where kid_id = 'KZTR-4821'", [id])
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Bramantyo Wijana')
    expect(await flockOf('Bramantyo Wijana')).toContain('Abigail Wiryawan')
  })
  it('pilihan yang belum disimpan tidak hilang diam-diam waktu keluar', async () => {
    const user = await server.openAs('superadmin', `/penggembalaan/${await helperId('Bramantyo Wijana')}/atur`)
    await user.click(await screen.findByRole('checkbox', { name: /Theo Marcellino/ }))
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Keluar tanpa Menyimpan?' })).getByRole('button', { name: 'Lanjut Mengisi' }))
    expect(screen.getByRole('checkbox', { name: /Theo Marcellino/ })).toBeChecked()
  })
  it('menyaring menurut umur', async () => {
    const user = await server.openAs('superadmin', `/penggembalaan/${await helperId('Bramantyo Wijana')}/atur`)
    await user.click(await screen.findByRole('button', { name: 'Semua anak (20)' }))
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(screen.getByRole('button', { name: '13 tahun ke atas (2)' }))
    await user.click(screen.getByRole('button', { name: 'Lihat 2 Anak' }))
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')!.textContent)).toEqual([
      expect.stringContaining('Dominic Suryanto'), expect.stringContaining('Leonard Santika'),
    ])
  })
  it('GB-6 kakak yang tidak aktif tetap bisa diberi anak', async () => {
    const user = await server.openAs('superadmin', `/penggembalaan/${await helperId('Lavinia Setyadi')}/atur`)
    await user.click(await screen.findByRole('checkbox', { name: /Theo Marcellino/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Lavinia Setyadi')
    expect(await flockOf('Lavinia Setyadi')).toEqual(['Nathanael Oentoro', 'Theo Marcellino'])
    // Yang tidak aktif dan belum menggembalakan juga tetap bisa dibuka dari ringkasan.
    await server.query("update public.helpers set active = false where name = 'Hanania Sudarma'")
    await server.openAs('superadmin', '/penggembalaan?lihat=semua')
    expect(await screen.findByRole('link', { name: 'Hanania Sudarma (tidak aktif)' })).toBeInTheDocument()
  })
  it('GB-2 gembala satu anak diganti dan dilepas dari profilnya', async () => {
    const user = await server.openAs('superadmin', '/anak/THEO-0001')
    const card = await screen.findByRole('region', { name: 'Gembala' })
    expect(await within(card).findByText('Belum punya gembala')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Pilih Gembala' }))
    await user.click(await screen.findByRole('combobox', { name: 'Kakak' }))
    expect(screen.getByRole('option', { name: /^Lavinia Setyadi ?Tidak aktif$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Cornelia Praba' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await within(card).findByText('Cornelia Praba')).toBeInTheDocument()
    await user.click(await within(card).findByRole('button', { name: 'Ganti Gembala' }))
    await screen.findByRole('combobox', { name: 'Kakak' })
    await choose(user, 'Kakak', 'Belum punya gembala')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await within(card).findByRole('button', { name: 'Pilih Gembala' })).toBeInTheDocument()
    expect(await flockOf('Cornelia Praba')).toHaveLength(6)
  })
  it('GB-8 riwayat gembala semua anak, dan di profil anak', async () => {
    const user = await server.openAs('superadmin', '/penggembalaan?lihat=semua')
    await user.click(await screen.findByRole('link', { name: 'Riwayat Gembala' }))
    await heading('Riwayat Gembala')
    const list = () => [...(screen.queryByRole('list', { name: 'Riwayat Gembala' })?.children ?? [])].map((item) => item.textContent)
    await waitFor(() => expect(list()).toHaveLength(8))
    expect(list().slice(0, 3)).toEqual([
      expect.stringMatching(/^Pindah dari Bramantyo Wijana ke Aurelia MahestiKak Galuh, 15 November 2026 pukul 13\.05Olivia Hartanto$/),
      expect.stringMatching(/^Mulai digembalakan Cornelia PrabaKak Galuh, 11 Oktober 2026/),
      expect.stringMatching(/^Dilepas dari Aurelia MahestiKak Galuh, 4 Oktober 2026/),
    ])
    // Anak yang dibagi dalam satu kali simpan menjadi satu catatan.
    expect(list().find((item) => item!.startsWith('Mulai digembalakan Aurelia'))).toContain('5 anak')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(screen.getByRole('button', { name: /^Pindah gembala/ }))
    await user.click(screen.getByRole('button', { name: /^Lihat 1 / }))
    await waitFor(() => expect(list()).toHaveLength(1))
    await user.click(screen.getByRole('link', { name: 'Olivia Hartanto' }))
    await heading('Olivia Hartanto')
    expect(server.calls.filter((call) => call.includes('shepherd_history'))).toHaveLength(1)
    await user.click(await screen.findByText('Riwayat Gembala'))
    const own = within(await screen.findByRole('list', { name: 'Riwayat Gembala' }))
    expect(own.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Pindah dari Bramantyo Wijana ke Aurelia Mahesti/), expect.stringMatching(/^Mulai digembalakan Bramantyo Wijana/),
    ])
    await server.openAs('pembina', '/penggembalaan/riwayat')
    await heading('Penggembalaan')
  })
  it('GB-8 pembagian yang banyak anaknya menampilkan enam nama dulu', async () => {
    await server.query(
      `insert into public.audit_log (at, action, subject, detail) select '2026-12-27 09:00+07', 'gembala_diubah', id, jsonb_build_object('nama', name, 'sebab', 'manual', 'menjadi', 'Kakak Lama')
       from public.kids order by id limit 9`,
    )
    const user = await server.openAs('superadmin', '/penggembalaan/riwayat')
    const move = within((await screen.findByText('Mulai digembalakan Kakak Lama, 9 anak')).closest('li')!)
    expect(move.getAllByRole('link')).toHaveLength(6)
    await user.click(move.getByRole('button', { name: 'Lihat Semua 9 Anak' }))
    expect(move.getAllByRole('link')).toHaveLength(9)
    expect(move.queryByRole('button')).toBeNull()
  })
  it('GB-6 pembina yang masih menggembalakan tidak bisa dihapus', async () => {
    await server.query('delete from public.roster_entries')
    const user = await server.openAs('superadmin', `/pembina/${await helperId('Lavinia Setyadi')}`)
    await user.click(await screen.findByRole('button', { name: 'Hapus Pembina' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hapus Pembina' }))
    expect(await screen.findByText(/masih menggembalakan anak/)).toBeInTheDocument()
  })
})
