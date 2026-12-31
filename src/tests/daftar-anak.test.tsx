import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { CACHE_KEY } from '../data/cache-key'
import { choose, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const kidNames = () => screen.getAllByRole('link', { name: /(hadir|poin)$/ }).map((link) => link.querySelector('.row-title')!.textContent)
const countKids = async (sql = 'true') => (await server.query<{ n: number }>(`select count(*)::int n from public.kids where ${sql}`))[0]!.n

describe('Daftar Anak', () => {
  it('AN-10 mencari sebagian nama atau ID', async () => {
    const user = await server.openAs('pembina', '/anak')
    expect(await screen.findByText('20 anak')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'kez')
    expect(await screen.findByText('2 dari 20 anak')).toBeInTheDocument()
    // Potongan yang cocok ditandai di setiap nama, dan namanya tetap terbaca utuh.
    const marks = () => [...document.querySelectorAll('mark')].map((mark) => mark.textContent)
    expect(marks()).toEqual(['Kez', 'Kez'])
    for (const name of kidNames()) expect(name).toMatch(/kez/i)
    await user.clear(screen.getByRole('searchbox'))
    expect(await screen.findByText('20 anak')).toBeInTheDocument()
    expect(marks()).toEqual([])
    await user.type(screen.getByRole('searchbox'), 'hvsa')
    expect(await screen.findByText('1 dari 20 anak')).toBeInTheDocument()
    expect(kidNames()).toEqual(['Dominic Suryanto'])
    // ID selalu tertulis di bawah nama, jadi potongan ID yang dicari juga terlihat.
    expect(marks()).toEqual(['HVSA'])
    expect(screen.getByRole('link', { name: /Dominic Suryanto/ })).toHaveTextContent(/HVSA-\d{4}/)
  })
  it('AN-13 mengganti rentang mengubah angka, anaknya tetap', async () => {
    const user = await server.openAs('pembina', '/anak')
    const row = async () => (await screen.findByRole('link', { name: /Dominic Suryanto/ })).textContent
    const before = await row()
    await (isArcadia ? choose(user, 'Pilih Periode', '2025-26') : choose(user, 'Pilih Tahun', '2025'))
    await waitFor(async () => expect(await row()).not.toBe(before))
    expect(await row()).toMatch(isArcadia ? /20 poin$/ : /2 kali hadir$/)
    expect(screen.getByText('20 anak')).toBeInTheDocument()
  })
  it('profil dibuka dari atas, dan tombol kembali mengembalikan posisi daftar', async () => {
    const user = await server.openAs('pembina', '/anak')
    const page = document.documentElement
    const kid = await screen.findByRole('link', { name: /Olivia Hartanto/ })
    page.scrollTop = 900
    fireEvent.scroll(window)
    await user.click(screen.getByRole('button', { name: '7-9 tahun' }))
    expect(page.scrollTop).toBe(900)
    fireEvent.scroll(window)
    await user.click(kid)
    await heading('Olivia Hartanto')
    expect(page.scrollTop).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    await heading('Daftar Anak')
    expect(page.scrollTop).toBe(900)
  })
  it('AN-12 pilihan saringan mengikuti cabang', async () => {
    const user = await server.openAs('pembina', '/anak')
    await user.click(await button('Filter'))
    const sheet = within(screen.getByRole('dialog'))
    const both = ['Jumlah Hadir', 'Persen Hadir', 'Pernah Hadir', 'Terakhir Hadir']
    expect(sheet.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'Umur', 'Umur Tertentu', 'Bulan Lahir', 'Status',
      ...(isArcadia ? ['Grup', 'Poin', 'GEMAR', ...both] : [...both, 'Kartu', 'Kelengkapan Data']),
      'Kolom yang Belum Diisi', 'Tanggal Terdaftar',
    ])
    await user.click(sheet.getByRole('button', { name: 'Tutup' }))
    await user.click(screen.getByRole('combobox', { name: 'Urutkan' }))
    expect(screen.queryAllByRole('option', { name: 'Poin tertinggi' })).toHaveLength(isArcadia ? 1 : 0)
  })
  it('X-13 filter yang hasilnya kosong tetap bisa diubah', async () => {
    const user = await server.openAs('pembina', isArcadia ? '/anak?bulan=6&grup=Love' : '/anak?kartu=belum-diambil&data=cukup')
    expect(await screen.findByText('Tidak ada anak yang cocok')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter, 2 filter dipakai' })).toBeEnabled()
    await user.click(screen.getAllByRole('button', { name: 'Hapus Semua Filter' })[0]!)
    expect(await screen.findByText('20 anak')).toBeInTheDocument()
  })
  it('saringan tidak hilang setelah membuka profil', async () => {
    const user = await server.openAs('pembina', '/anak')
    await user.click(await button('7-9 tahun'))
    const before = kidNames()
    expect(before.length).toBeLessThan(20)
    await user.click(screen.getAllByRole('link', { name: /(hadir|poin)$/ })[0]!)
    await heading('Data Diri')
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    await screen.findByRole('searchbox')
    expect(kidNames()).toEqual(before)
  })
})

describe('Tambah dan ubah anak', () => {
  it('AN-3 cukup nama, profilnya langsung terbuka', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.click(await button('Simpan'))
    expect(await screen.findAllByText('Nama wajib diisi.')).not.toHaveLength(0)
    expect(await countKids()).toBe(20)
    await user.type(screen.getByLabelText('Nama Lengkap'), 'Yemima Contoh')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await heading('Yemima Contoh')).toBeInTheDocument()
    expect(await countKids("name = 'Yemima Contoh' and id ~ '^[A-Z]{4}-[0-9]{4}$'")).toBe(1)
  })
  it('AN-8 nama mirip diperingatkan dan tetap bisa disimpan', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.type(await screen.findByLabelText('Nama Lengkap'), 'Abigail Wiriawan')
    expect(await screen.findByText('Sudah ada anak dengan nama mirip:')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abigail Wiryawan, 8 tahun' })).toHaveAttribute('href', '/anak/KZTR-4821')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await heading('Abigail Wiriawan')).toBeInTheDocument()
  })
  it('AN-5 dan AN-6 tanggal lahir setelah hari ini ditolak, nomor HP hanya angka', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.type(await screen.findByLabelText('Nama Lengkap'), 'Yemima Contoh')
    await user.type(screen.getByLabelText('Tanggal'), '28')
    await choose(user, 'Bulan', 'Desember')
    await user.type(screen.getByLabelText('Tahun'), '2026')
    await user.type(screen.getByLabelText('Nomor HP'), '0812-3000 abc')
    expect(screen.getByLabelText('Nomor HP')).toHaveValue('08123000')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(screen.getAllByText('Isi tanggal antara 1 Januari 2000 dan hari ini.')).not.toHaveLength(0)
    expect(await countKids()).toBe(20)
  })
  it('hanya kolom yang diubah yang dikirim', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821/ubah')
    const school = await screen.findByLabelText('Nama Sekolah')
    await server.query("update public.kids set address = 'Alamat baru dari petugas lain' where id = 'KZTR-4821'")
    await user.clear(school)
    await user.type(school, 'SD Baru')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(server.calls.filter((call) => call.startsWith('PATCH'))).toHaveLength(1))
    expect(server.calls.find((call) => call.startsWith('PATCH'))).toMatch(/\{"school":"SD Baru"\}$/)
    await waitFor(async () => expect(await countKids("school = 'SD Baru' and address = 'Alamat baru dari petugas lain'")).toBe(1))
  })
  it('gagal menyimpan: isian tidak hilang dan alasannya tampil', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.type(await screen.findByLabelText('Nama Lengkap'), 'Yemima Contoh')
    server.online = false
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Tidak bisa tersambung. Periksa internet, lalu coba lagi.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nama Lengkap')).toHaveValue('Yemima Contoh')
  })
  it('jawaban yang hilang lalu dikirim ulang tidak membuat anak kedua', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.type(await screen.findByLabelText('Nama Lengkap'), 'Yosua Mandagi')
    server.loseAnswer = 'POST /rest/v1/kids'
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Tidak bisa tersambung. Periksa internet, lalu coba lagi.')).toBeInTheDocument()
    expect(await countKids("name = 'Yosua Mandagi'")).toBe(1)
    server.loseAnswer = null
    // Namanya sempat dirapikan sebelum disimpan lagi.
    await user.type(screen.getByLabelText('Nama Lengkap'), 'a')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yosua Mandagia')
    expect(await countKids("name like 'Yosua Mandagi%'")).toBe(1)
  })
  it('AN-2 grup hanya di Arcadia, AN-15 tidak ada tanda tamu', async () => {
    await server.openAs('pembina', '/anak/baru')
    await heading('Tambah Anak')
    expect(screen.queryByText(/tamu/i)).not.toBeInTheDocument()
    expect(screen.queryAllByRole('group', { name: 'Grup' })).toHaveLength(isArcadia ? 1 : 0)
  })
})

describe('Data di HP', () => {
  const asked = () => server.calls.filter((call) => call.includes('"kids"')).map((call) => JSON.parse(call.slice(call.indexOf('{'))) as { p_key: string; p_seen: string | null })
  const kept = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return (JSON.parse(localStorage.getItem(CACHE_KEY)!) as { state: { queries: { queryKey: string[] }[] } }).state.queries.filter((query) => query.queryKey[0] === 'kids').map((query) => query.queryKey[1])
  }
  it('daftar yang belum berubah tidak diunduh lagi saat aplikasi dibuka, dan yang berubah diperbarui', async () => {
    await server.openAs('pembina', '/anak')
    await screen.findByText('Dominic Suryanto')
    await kept()
    expect(asked()).toMatchObject([{ p_seen: null }])
    server.calls.length = 0
    server.open('/anak')
    expect(await screen.findByText('Dominic Suryanto')).toBeInTheDocument()
    await waitFor(() => expect(asked()).toHaveLength(1))
    expect(asked()[0]!.p_seen).toMatch(/^[0-9a-f]{32}$/)
    await kept()
    await server.query("update public.kids set name = 'Nama Terbaru' where name = 'Dominic Suryanto'")
    server.open('/anak')
    expect(await screen.findByText('Nama Terbaru')).toBeInTheDocument()
  })
  it('hanya daftar periode atau tahun berjalan yang disimpan, supaya penyimpanan HP tidak penuh', async () => {
    const user = await server.openAs('pembina', '/anak')
    await screen.findByText('Dominic Suryanto')
    await (isArcadia ? choose(user, 'Pilih Periode', '2025-26') : choose(user, 'Pilih Tahun', '2025'))
    await waitFor(() => expect(asked()).toHaveLength(2))
    expect(await kept()).toEqual([isArcadia ? '2026-27' : '2026'])
  })
  it('alamat, nomor HP, dan nama orang tua tidak ikut disimpan', async () => {
    const user = await server.openAs('pembina', '/anak')
    await user.click(await screen.findByRole('link', { name: /Abigail Wiryawan/ }))
    await screen.findByText('Ratna Wiryawan')
    await waitFor(() => expect(JSON.stringify({ ...localStorage })).toContain('Abigail'), { timeout: 3000 })
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Ratna|Jl\. Contoh|0812000/)
  })
})
