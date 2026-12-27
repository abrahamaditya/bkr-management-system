import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const countKids = async (sql = 'true') => (await server.query<{ n: number }>(`select count(*)::int n from public.kids where ${sql}`))[0]!.n

describe('Profil anak', () => {
  it('AN-4 menampilkan umur, tanpa kelas', async () => {
    await server.openAs('pembina', '/anak/KZTR-4821')
    expect(await screen.findByText(/^8 tahun/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kelas/i)
  })
  it('AN-4 anak tanpa tanggal lahir ditandai', async () => {
    await server.openAs('pembina', '/anak/DFCU-8816')
    expect(await screen.findByText(/^Umur belum diisi/)).toBeInTheDocument()
  })
  it('poin hanya di Arcadia, status kartu hanya di MDL', async () => {
    await server.openAs('pembina', '/anak/KZTR-4821')
    await heading('Data Diri')
    expect(screen.queryAllByRole('heading', { name: 'Poin' })).toHaveLength(isArcadia ? 1 : 0)
    expect(screen.queryAllByRole('heading', { name: 'Kartu Anak' })).toHaveLength(isArcadia ? 0 : 1)
  })
  it.runIf(isArcadia)('PO-5 dan PO-6 tombol poin mengubah 10 dan berhenti di nol', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    const minus = () => screen.getByRole('button', { name: 'Kurangi 10 poin Hafalan' })
    await heading('Poin')
    expect(minus()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Tambah 10 poin Hafalan' }))
    await waitFor(() => expect(minus()).toBeEnabled())
    await user.click(minus())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tambah 10 poin Hafalan' })).toBeEnabled())
    await waitFor(() => expect(minus()).toBeDisabled())
  })
  it.runIf(isArcadia)('PR-4 poin periode yang sudah ditutup tidak bisa diubah', async () => {
    const user = await server.openAs('superadmin', '/anak/KZTR-4821')
    await heading('Poin')
    await choose(user, 'Pilih periode', '2025-26')
    expect(await screen.findByText(/^Periode 2025-26 sudah ditutup/)).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /10 poin/ })).toHaveLength(0)
    expect(screen.queryByRole('group', { name: 'GEMAR' })).not.toBeInTheDocument()
  })
  it.skipIf(isArcadia)('KR-2 status diambil baru bisa diubah setelah kartunya dicetak', async () => {
    await server.openAs('superadmin', '/anak/LOPB-9042')
    expect(await screen.findByText('Kartu belum dicetak')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lapor masalah kartu' })).not.toBeInTheDocument()

    await server.query("update public.kids set card_printed = true where id = 'LOPB-9042'")
    const user = await server.openAs('pembina', '/anak/LOPB-9042')
    await user.click(await screen.findByRole('switch', { name: 'Sudah diambil' }))
    await waitFor(async () => expect(await countKids("id = 'LOPB-9042' and card_printed and card_delivered")).toBe(1))
  })
})

describe('AK-5 hapus dan gabung anak', () => {
  it('pembina tidak punya tombolnya', async () => {
    await server.openAs('pembina', '/anak/KZTR-4821')
    await heading('Data Diri')
    expect(screen.queryByRole('button', { name: 'Hapus anak' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Gabung data dobel' })).not.toBeInTheDocument()
    await server.openAs('pembina', '/anak/KZTR-4821/gabung')
    expect(await heading('Data Diri')).toBeInTheDocument()
  })
  it('AN-9 konfirmasi menyebut kehadiran dan poin yang ikut terhapus', async () => {
    const [lost] = await server.query<{ n: number; p: number }>(
      `select (select count(*)::int from public.attendance where kid_id = 'KZTR-4821') n,
              (select coalesce(sum(total), 0)::int from public.kid_points where kid_id = 'KZTR-4821') p`,
    )
    const user = await server.openAs('superadmin', '/anak/KZTR-4821')
    await user.click(await button('Hapus anak'))
    const dialog = within(screen.getByRole('dialog', { name: 'Hapus Abigail Wiryawan?' }))
    const body = isArcadia ? `${lost!.n} catatan kehadiran dan ${lost!.p} poin` : `${lost!.n} catatan kehadiran`
    expect(await dialog.findByText(`${body} ikut terhapus. Data yang dihapus tidak bisa dikembalikan.`)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Hapus anak' }))
    expect(await screen.findByText('19 anak')).toBeInTheDocument()
    expect(await countKids("id = 'KZTR-4821'")).toBe(0)
  })
  it('gagal menghapus tidak dilaporkan berhasil (X-9)', async () => {
    const user = await server.openAs('superadmin', '/anak/KZTR-4821')
    await user.click(await button('Hapus anak'))
    const dialog = within(screen.getByRole('dialog'))
    await dialog.findByText(/ikut terhapus/)
    // Aturan akses yang menolak tidak memberi kesalahan. Barisnya hanya tidak terhapus.
    await server.query('create policy tes on public.kids as restrictive for delete to authenticated using (false)')
    await user.click(dialog.getByRole('button', { name: 'Hapus anak' }))
    expect(await dialog.findByText('Data ini sudah tidak ada. Mungkin baru dihapus petugas lain.')).toBeInTheDocument()
    expect(screen.queryByText('Terhapus')).not.toBeInTheDocument()
    expect(await countKids("id = 'KZTR-4821'")).toBe(1)
  })
  it('menggabungkan data dobel dengan pratinjau', async () => {
    const user = await server.openAs('superadmin', '/anak/YHNA-7361/gabung')
    await user.click(await button(/^Kezia Gunadi/))
    // Di MDL, dua dari tiga kehadiran data dobel ada di kegiatan yang juga dihadiri data utama.
    expect(await screen.findByText(isArcadia ? /^Kehadiran tetap/ : /^1 kehadiran dipindahkan/)).toBeInTheDocument()
    expect(screen.queryAllByText('2 kehadiran di kegiatan yang sama dihitung sekali.')).toHaveLength(isArcadia ? 0 : 1)
    expect(screen.getByText('Nama tetap Kezia Gunardi.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Gabungkan' }))
    expect(await heading('Data Diri')).toBeInTheDocument()
    expect(await countKids("id = 'DBLE-0002'")).toBe(0)
    expect(await countKids("id = 'YHNA-7361'")).toBe(1)
  })
  it.runIf(isArcadia)('data yang punya poin belum bisa dihapus lewat penggabungan', async () => {
    const user = await server.openAs('superadmin', '/anak/YHNA-7361/gabung')
    await user.click(await button(/^Kezia Gunadi/))
    await user.click(await button('Tukar'))
    expect(await screen.findByText('Data yang dihapus masih punya poin, jadi belum bisa digabung.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gabungkan' })).toBeDisabled()
  })
})
