import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { choose, pickDate, startServer } from '../test/app'

const made = vi.hoisted(() => ({ zip: vi.fn(), picture: vi.fn(), saved: vi.fn() }))
vi.mock('../report/cards', async (original) => ({ ...(await original<typeof import('../report/cards')>()), cardsZip: made.zip, cardPicture: made.picture }))
vi.mock('../lib/download', () => ({ saveFile: made.saved }))

const heading = (name: string | RegExp) => screen.findByRole('heading', { name })
const button = (name: string | RegExp) => screen.findByRole('button', { name })
let server: Awaited<ReturnType<typeof startServer>>
beforeEach(async () => {
  for (const mock of Object.values(made)) mock.mockReset()
  made.zip.mockResolvedValue(new Blob(['zip']))
  made.picture.mockResolvedValue(new Blob(['png']))
  // Blob buatan jsdom tidak dikenal URL bawaan Node.
  URL.createObjectURL = () => 'blob:kartu'
  URL.revokeObjectURL = () => {}
  server = await startServer()
})
const rows = () => within(screen.getAllByRole('list').at(-1)!).getAllByRole('listitem').map((item) => item.textContent)

describe.runIf(branch.id === 'arcadia')('Arcadia', () => {
  it('tidak punya menu dan layar kartu', async () => {
    await server.openAs('superadmin', '/kartu')
    await screen.findByRole('link', { name: 'Hari Ini' })
    expect(screen.queryByRole('link', { name: 'Kartu Anak' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Kartu Anak' })).toBeNull()
    expect(server.calls.some((call) => call.includes('card'))).toBe(false)
  })
})

describe.runIf(branch.id === 'mdl')('Kartu Anak', () => {
  const batchId = async (number: number) => (await server.query<{ id: string }>('select id from public.card_batches where number = $1', [number]))[0]!.id
  const events = async () => within(await screen.findByRole('list', { name: 'Riwayat Kartu' })).getAllByRole('listitem').map((item) => item.textContent)
  const steps = () => within(screen.getByRole('list', { name: 'Status kartu' })).getAllByRole('listitem').map((item) => item.textContent)

  it('KR-3, KR-5, dan KR-6 dari isi otomatis sampai batch berikutnya terbuka', async () => {
    const user = await server.openAs('pembina', '/kartu')
    expect(await button('Batch 3 (4)')).toHaveAttribute('aria-pressed', 'true')
    expect(rows()).toEqual([
      expect.stringMatching(/Eunike Halim.*hadir 5 kali/),
      expect.stringMatching(/Jonathan Wibisono.*hadir 5 kali/),
      expect.stringMatching(/Kezia Gunardi.*kartu hilang, dibayar 20 Desember 2026 \(cash\)/),
      expect.stringMatching(/Petra Nugraha.*kartu rusak, dibayar 19 Desember 2026 \(transfer\)/),
    ])
    await user.click(screen.getByRole('button', { name: 'Cetak Batch 3' }))
    await heading('Batch 3')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('4 kartu'))

    await user.click(screen.getByRole('button', { name: 'Keluarkan Petra Nugraha dari batch' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 kartu'))
    expect(screen.getByText('Satu file ZIP berisi 3 gambar, siap cetak ukuran 7,5 x 11 cm.')).toBeInTheDocument()
    let finish = (_: Blob) => {}
    made.zip.mockImplementationOnce((_kids, onDone: (cards: number) => void) => {
      onDone(2)
      return new Promise<Blob>((resolve) => (finish = resolve))
    })
    await user.click(screen.getByRole('button', { name: 'Unduh Semua Kartu' }))
    expect(await button('Menyiapkan 2 dari 3...')).toBeDisabled()
    finish(new Blob(['zip']))
    await waitFor(() => expect(made.saved).toHaveBeenCalledWith(expect.any(Blob), 'Kartu BKR Batch 3.zip'))
    expect(await button('Unduh Semua Kartu')).toBeEnabled()
    expect(made.zip.mock.calls[0]![0].map((kid: { name: string }) => kid.name)).toEqual(['Eunike Halim', 'Jonathan Wibisono', 'Kezia Gunardi'])
    // Mengunduh kartu saja belum mengubah status kartu.
    expect(await server.query('select 1 from public.card_batches where number = 3 and printed_at is null')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Selesai Dicetak' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Batch 4 bisa mulai dicetak')
    await user.click(screen.getByRole('button', { name: 'Ya, Selesai' }))
    await screen.findByText('Dicetak 27 Desember 2026')
    expect(await server.query("select id from public.kids where id in ('YHNA-7361', 'LOPB-9042', 'TUVE-1479') and card_printed and not card_delivered")).toHaveLength(3)
    expect(await server.query('select kid_id from public.card_requests')).toEqual([{ kid_id: 'RKWI-4416' }])
    expect(screen.queryByRole('button', { name: 'Batalkan Batch' })).toBeNull()

    await server.openAs('pembina', '/kartu')
    await button('Batch 4 (1)')
    expect(screen.getByRole('button', { name: 'Cetak Batch 4' })).toBeEnabled()
  })
  it('KR-3 selama satu batch dicetak, batch berikutnya mengumpulkan kartu tetapi belum bisa dicetak', async () => {
    await server.query("with b as (insert into public.card_batches (number, created_at) values (3, '2026-12-27 08:00+07') returning id) insert into public.card_prints (batch_id, kid_id) select id, 'LOPB-9042' from b")
    const user = await server.openAs('pembina', '/kartu')
    await button('Batch 4 (3)')
    expect(screen.queryByRole('button', { name: /^Cetak Batch/ })).toBeNull()
    expect(screen.getByText('Bisa dicetak setelah Batch 3 selesai.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^Batch 3Sedang dicetak sejak 27 Desember 2026/ }))
    await user.click(await button('Batalkan Batch'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan Batch' }))
    await button('Batch 3 (4)')
    expect(screen.getByRole('button', { name: 'Cetak Batch 3' })).toBeEnabled()
  })
  it('KR-5 anak yang belum masuk batch ada di daftar sendiri dengan alasannya', async () => {
    await server.query("update public.kids set mobile = null, address = '-' where id = 'LOPB-9042'")
    await server.query("update public.kids set birth_date = '2015-07-01' where id = 'TUVE-1479'")
    const user = await server.openAs('pembina', '/kartu')
    await button('Batch 3 (2)')
    expect(screen.getByText('Data lengkap, belum 11 tahun per 1 Juli, hadir minimal 4 kali dalam 2 bulan terakhir.')).toBeInTheDocument()
    await user.click(await button('Belum Dicetak (5)'))
    expect(rows()).toEqual([
      expect.stringMatching(/Eunike Halim.*hadir 5 kaliBelum diisi: nomor HP, alamat$/),
      expect.stringMatching(/Jonathan Wibisono.*hadir 5 kaliSudah 11 tahun pada 1 Juli 2026$/),
      expect.stringMatching(/Kezia Gunadi.*hadir 3 dari 4 kaliBelum diisi: tanggal lahir, orang tua, nomor HP, alamat$/),
      expect.stringMatching(/Olivia Hartanto.*hadir 3 dari 4 kali$/),
      expect.stringMatching(/Theo Marcellino.*hadir 0 dari 4 kaliBelum diisi: orang tua, nomor HP, alamat$/),
    ])
    const only = async (name: string) => {
      await user.click(screen.getByRole('button', { name }))
      const names = rows().map((row) => row!.match(/(Eunike|Jonathan|Kezia|Olivia|Theo)/)![0])
      await user.click(screen.getByRole('button', { name }))
      return names
    }
    expect(await only('Tinggal lengkapi data')).toEqual(['Eunike'])
    expect(await only('11 tahun ke atas')).toEqual(['Jonathan'])
    expect(await only('Hadir di bawah 4 kali')).toEqual(['Kezia', 'Olivia', 'Theo'])
    await user.click(screen.getByRole('link', { name: /Olivia Hartanto/ }))
    const needs = within((await screen.findByRole('heading', { name: 'Supaya Bisa Dicetak' })).parentElement!)
    expect(needs.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Hadir minimal 4 kaliBaru 3 kali dalam 2 bulan terakhir'])
    expect(screen.queryByRole('button', { name: 'Lapor Masalah' })).toBeNull()
  })
  it('KR-5 dan KR-14 profil menyebut yang harus dilengkapi, dan anak 11 tahun ke atas bisa tetap dicetak', async () => {
    await server.query("update public.kids set mobile = null, address = '-' where id = 'LOPB-9042'")
    await server.query("update public.kids set birth_date = '2015-07-01' where id = 'TUVE-1479'")
    await server.openAs('pembina', '/anak/LOPB-9042')
    expect(await screen.findByText('Isi nomor HP dan alamat')).toBeInTheDocument()
    expect(steps()).toEqual(['Belum masuk batch', 'Belum dicetak', 'Belum diambil'])
    expect(screen.getByRole('link', { name: 'Lengkapi Data' })).toHaveAttribute('href', '/anak/LOPB-9042/ubah')
    expect(screen.queryByRole('switch', { name: /^Tetap Cetak Kartu/ })).toBeNull()

    const user = await server.openAs('pembina', '/anak/TUVE-1479')
    expect((await screen.findByText('Tidak ikut dicetak')).parentElement).toHaveTextContent('Sudah 11 tahun pada 1 Juli 2026')
    expect(screen.queryByRole('heading', { name: 'Supaya Bisa Dicetak' })).toBeNull()
    expect(screen.getByText('Untuk anak yang belum kelas 6 SD. Berlaku sampai Juni 2027.')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /^Tetap Cetak Kartu/ }))
    await waitFor(() => expect(steps()).toEqual(['Masuk Batch 3', 'Menunggu dicetak', 'Belum diambil']))
    await user.click(screen.getByRole('switch', { name: /^Tetap Cetak Kartu/ }))
    expect(await screen.findByText('Tidak ikut dicetak')).toBeInTheDocument()
  })
  it('KR-2 membagikan kartu dari riwayat batch', async () => {
    const user = await server.openAs('pembina', '/kartu')
    await user.click(await button('Riwayat Batch (2)'))
    await user.click(await screen.findByRole('link', { name: /^Batch 2/ }))
    await heading('Batch 2')
    const waiting = () => screen.queryAllByRole('button', { name: /^Kartu .* sudah diambil$/, pressed: false })
    await waitFor(() => expect(waiting().length).toBeGreaterThan(0))
    const before = waiting().length
    await user.click(waiting()[0]!)
    await waitFor(() => expect(waiting()).toHaveLength(before - 1))
    expect(await server.query("select actor_role from public.card_events where kind = 'diambil' and at >= '2026-12-27'")).toEqual([{ actor_role: 'pembina' }])
  })
  it('KR-4, KR-7, dan KR-9 melaporkan kartu hilang dengan pembayarannya, lalu membatalkannya', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    const card = await screen.findByRole('region', { name: 'Kartu Anak' })
    expect(await within(card).findByRole('link', { name: 'Batch 1' })).toBeInTheDocument()
    expect(steps()).toEqual(['Masuk Batch 1', 'Sudah dicetak15 Februari 2026', 'Sudah diambil'])
    expect(await events()).toEqual([expect.stringMatching(/^Kartu diambilKak Aurel, 22 Februari 2026/), expect.stringMatching(/^Dicetak di Batch 1Kak Galuh, 15 Februari 2026/)])

    await user.click(within(card).getByRole('button', { name: 'Lapor Masalah' }))
    const form = within(screen.getByRole('dialog', { name: 'Lapor Kartu Abigail Wiryawan' }))
    expect(form.getByText('Rp20.000')).toBeInTheDocument()
    expect(form.getByLabelText('Tanggal Bayar')).toHaveTextContent('Minggu, 27 Desember 2026')
    await user.click(form.getByRole('button', { name: 'Kirim Laporan' }))
    expect(form.getAllByText('Pilih salah satu.')).toHaveLength(2)
    await user.click(form.getByRole('button', { name: 'Kartu hilang' }))
    await user.click(form.getByRole('button', { name: 'Transfer' }))
    await user.click(form.getByLabelText('Tanggal Bayar'))
    expect(screen.getByRole('button', { name: 'Senin, 28 Desember 2026' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Minggu, 27 Desember 2026' }))
    await pickDate(user, 'Tanggal Bayar', '2026-12-26')
    await user.click(form.getByRole('button', { name: 'Kirim Laporan' }))
    await waitFor(() => expect(steps()).toEqual(['Masuk Batch 3', 'Menunggu dicetak ulang', 'Belum diambil']))
    expect(within(card).getByText('Kartu hilang')).toBeInTheDocument()
    expect((await events())[0]).toMatch(/^Kartu dilaporkan hilangRp20\.000 dibayar 26 Desember 2026 \(transfer\)Kak Aurel, 27 Desember 2026/)
    expect(await server.query("select r.reason, p.fee, p.paid_on::text, p.paid_with from public.card_requests r join public.card_payments p on p.id = r.payment_id where r.kid_id = 'KZTR-4821'")).toEqual([
      { reason: 'hilang', fee: 20000, paid_on: '2026-12-26', paid_with: 'transfer' },
    ])
    expect(within(card).queryByRole('switch')).toBeNull()

    await user.click(within(card).getByRole('button', { name: 'Batalkan Laporan' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan Laporan' }))
    await within(card).findByRole('button', { name: 'Lapor Masalah' })
    expect((await events()).map((item) => item!.split('Kak Aurel')[0])).toEqual(expect.arrayContaining(['Laporan dibatalkan']))
    expect(await events()).toHaveLength(4)
  })
  it('KR-12 kartu yang salah nama dilaporkan tanpa pembayaran', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    const card = await screen.findByRole('region', { name: 'Kartu Anak' })
    await user.click(await within(card).findByRole('button', { name: 'Lapor Masalah' }))
    const form = within(screen.getByRole('dialog', { name: 'Lapor Kartu Abigail Wiryawan' }))
    await user.click(form.getByRole('button', { name: 'Nama di kartu salah' }))
    expect(form.getByText('Gratis')).toBeInTheDocument()
    expect(form.getByText('Abigail Wiryawan')).toBeInTheDocument()
    expect(form.getByRole('link', { name: 'Ubah Data Anak' })).toHaveAttribute('href', '/anak/KZTR-4821/ubah')
    expect(form.queryByLabelText('Tanggal Bayar')).toBeNull()
    expect(form.queryByRole('button', { name: 'Cash' })).toBeNull()
    await user.click(form.getByRole('button', { name: 'Kirim Laporan' }))
    await waitFor(() => expect(steps()).toEqual(['Masuk Batch 3', 'Menunggu dicetak ulang', 'Belum diambil']))
    expect(within(card).getByText('Nama di kartu salah')).toBeInTheDocument()
    expect((await events())[0]).toMatch(/^Nama di kartu dilaporkan salahKak Aurel, 27 Desember 2026/)
    expect(await server.query("select 1 from public.card_payments where kid_id = 'KZTR-4821'")).toEqual([])

    await server.openAs('pembina', '/kartu')
    await button('Batch 3 (5)')
    expect(rows()).toContainEqual(expect.stringMatching(/Abigail Wiryawan.*nama di kartu salah, gratis/))
  })
  it('KR-13 uang cetak ulang dijumlahkan per batch, tanpa laporan yang dibatalkan', async () => {
    const user = await server.openAs('pembina', '/kartu')
    await user.click(await screen.findByRole('link', { name: 'Uang Cetak Ulang' }))
    await heading('Uang Cetak Ulang')
    const totals = () => [...document.querySelectorAll('dl > div')].map((item) => item.textContent)
    const batches = () => [...document.querySelectorAll('summary')].map((item) => item.textContent)
    const inside = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((item) => item.textContent)
    await waitFor(() => expect(totals()).toEqual(['TotalRp60.000', 'CashRp20.000', 'TransferRp40.000']))
    expect(batches()).toEqual([
      'Batch 3Rp40.000Belum dicetakCash Rp20.000, transfer Rp20.000',
      'Batch 2Rp20.000Dicetak 9 Agustus 2026Cash Rp0, transfer Rp20.000',
      'Tidak Masuk BatchRp0Cash Rp0, transfer Rp0',
    ])
    expect(screen.getByText('1 pembayaran tidak dihitung karena laporannya dibatalkan.')).toBeInTheDocument()
    expect(inside('Batch 3')).toEqual([
      expect.stringMatching(/^Kezia GunardiRp20\.000Kartu hilang, dibayar 20 Desember 2026 \(cash\)Dicatat Kak Aurel, 20 Desember 2026 pukul 10\.15$/),
      expect.stringMatching(/^Petra NugrahaRp20\.000Kartu rusak, dibayar 19 Desember 2026 \(transfer\)/),
    ])
    for (const closed of document.querySelectorAll('details')) closed.open = true
    expect(inside('Tidak Masuk Batch')).toEqual([
      expect.stringMatching(/^Calista DarmadiRp20\.000.*Dicatat Kak Galuh.*Laporannya dibatalkan, jadi tidak dihitung$/),
    ])

    await choose(user, 'Urutkan', 'Batch terlama')
    await waitFor(() => expect(batches().map((item) => item!.split('Rp')[0])).toEqual(['Batch 2', 'Batch 3', 'Tidak Masuk Batch']))
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await choose(user, 'Batch', /^Batch 3/)
    await user.click(screen.getByRole('button', { name: 'Lihat 2 Pembayaran' }))
    expect(totals()).toEqual(['TotalRp40.000', 'CashRp20.000', 'TransferRp20.000'])
    await user.type(screen.getByRole('searchbox'), 'petra')
    await waitFor(() => expect(batches()).toEqual(['Batch 3Rp20.000Belum dicetakCash Rp0, transfer Rp20.000']))
  })
  it('KR-9 riwayat memuat cetak pertama, laporan, dan cetak ulang', async () => {
    await server.openAs('pembina', '/anak/MPLD-1093')
    expect(await events()).toEqual([
      expect.stringContaining('16 Agustus 2026'),
      expect.stringMatching(/^Dicetak ulang di Batch 2.*9 Agustus 2026/),
      expect.stringMatching(/^Kartu dilaporkan hilangRp20\.000 dibayar 26 Juli 2026 \(transfer\)/),
      expect.stringContaining('22 Februari 2026'),
      expect.stringMatching(/^Dicetak di Batch 1.*15 Februari 2026/),
    ])
  })
  it('KR-9 batch lama yang petugasnya tidak tercatat hanya memuat tanggalnya', async () => {
    await server.query(`update public.card_events set actor = null, actor_role = null where kid_id = 'MPLD-1093' and batch_number = 1`)
    await server.openAs('pembina', '/anak/MPLD-1093')
    expect((await events()).at(-1)).toBe('Dicetak di Batch 115 Februari 2026')
  })
  it('KR-8 melihat dan membagikan gambar satu kartu', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    await user.click(await button('Lihat Gambar Kartu'))
    expect(await screen.findByRole('img', { name: 'Kartu Abigail Wiryawan dengan QR KZTR-4821' })).toBeInTheDocument()
    await user.click(await button('Simpan Gambar'))
    await waitFor(() => expect(made.saved).toHaveBeenCalledWith(expect.any(File), 'KZTR-4821 - Abigail Wiryawan.png'))
  })
  it('gagal membuat kartu diberi tahu dan bisa dicoba lagi', async () => {
    made.zip.mockRejectedValueOnce(new Error('putus'))
    const user = await server.openAs('pembina', `/kartu/${await batchId(1)}`)
    await user.click(await button('Unduh Semua Kartu'))
    expect(await screen.findByText(/^Kartunya belum bisa dibuat/)).toBeInTheDocument()
    await user.click(await button('Unduh Semua Kartu'))
    await waitFor(() => expect(made.saved).toHaveBeenCalledOnce())
  })
  it('FU-1 daftar kartu yang belum diambil bisa dipilih per batch', async () => {
    const user = await server.openAs('superadmin', '/rekap?bagian=kartu&daftar=kartu')
    await user.click(await button('Filter'))
    await user.click(screen.getByRole('button', { name: /^Batch 1 \(/ }))
    await user.click(screen.getByRole('button', { name: /^Lihat \d+ Anak$/ }))
    const expected = await server.query<{ name: string }>(
      `select k.name from public.kids k join public.card_prints p on p.kid_id = k.id join public.card_batches b on b.id = p.batch_id
       where b.number = 1 and not k.card_delivered order by lower(k.name)`,
    )
    const sheet = within(screen.getByRole('dialog', { name: 'Kartu Belum Diambil' }))
    expect(sheet.getAllByRole('listitem').filter((item) => item.textContent!.includes('Batch 1') && within(item).queryAllByRole('link').length > 0)).toHaveLength(expected.length)
    expect(sheet.queryByText('Batch 2', { selector: 'span' })).toBeNull()
  })
})
