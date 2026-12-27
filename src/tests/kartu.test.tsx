import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { choose, pickDate, startServer } from '../test/app'

const made = vi.hoisted(() => ({ pdf: vi.fn(), picture: vi.fn(), saved: vi.fn() }))
vi.mock('../report/cards', () => ({ cardsPdf: made.pdf, cardPicture: made.picture }))
vi.mock('../lib/download', () => ({ saveFile: made.saved }))

const heading = (name: string | RegExp) => screen.findByRole('heading', { name })
const button = (name: string | RegExp) => screen.findByRole('button', { name })
let server: Awaited<ReturnType<typeof startServer>>
beforeEach(async () => {
  for (const mock of Object.values(made)) mock.mockReset()
  made.pdf.mockResolvedValue(new Blob(['pdf']))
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

  it('KR-3, KR-5, dan KR-6 dari isi otomatis sampai batch berikutnya terbuka', async () => {
    const user = await server.openAs('pembina', '/kartu')
    expect(await button('Batch 3 (4)')).toHaveAttribute('aria-pressed', 'true')
    expect(rows()).toEqual([
      expect.stringMatching(/Eunike Halim.*Hadir 5 kali/),
      expect.stringMatching(/Jonathan Wibisono.*Hadir 5 kali/),
      expect.stringMatching(/Kezia Gunardi.*Kartu hilang, dibayar 20 Desember 2026 \(cash\)/),
      expect.stringMatching(/Petra Nugraha.*Kartu rusak, dibayar 19 Desember 2026 \(transfer\)/),
    ])
    await user.click(screen.getByRole('button', { name: 'Mulai cetak (4 kartu)' }))
    await heading('Batch 3')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('4 kartu'))

    await user.click(screen.getByRole('button', { name: 'Keluarkan Petra Nugraha dari batch' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 kartu'))
    await user.click(screen.getByRole('button', { name: 'A3+, isi 16' }))
    expect(screen.getByText('3 kartu di 1 lembar')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unduh PDF' }))
    await waitFor(() => expect(made.saved).toHaveBeenCalledWith(expect.any(Blob), 'Kartu BKR Batch 3.pdf'))
    expect(made.pdf.mock.calls[0]![1].map((kid: { name: string }) => kid.name)).toEqual(['Eunike Halim', 'Jonathan Wibisono', 'Kezia Gunardi'])
    // Mengunduh PDF saja belum mengubah status kartu.
    expect(await server.query('select 1 from public.card_batches where number = 3 and printed_at is null')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Selesai dicetak' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Batch 4 bisa mulai dicetak')
    await user.click(screen.getByRole('button', { name: 'Ya, selesai' }))
    await screen.findByText('Dicetak 27 Desember 2026')
    expect(await server.query("select id from public.kids where id in ('YHNA-7361', 'LOPB-9042', 'TUVE-1479') and card_printed and not card_delivered")).toHaveLength(3)
    expect(await server.query('select kid_id from public.card_requests')).toEqual([{ kid_id: 'RKWI-4416' }])
    expect(screen.queryByRole('button', { name: 'Batalkan batch' })).toBeNull()

    await server.openAs('pembina', '/kartu')
    await button('Batch 4 (1)')
    expect(screen.getByRole('button', { name: 'Mulai cetak (1 kartu)' })).toBeEnabled()
  })
  it('KR-3 selama satu batch dicetak, batch berikutnya mengumpulkan kartu tetapi belum bisa dicetak', async () => {
    await server.query("with b as (insert into public.card_batches (number, created_at) values (3, '2026-12-27 08:00+07') returning id) insert into public.card_prints (batch_id, kid_id) select id, 'LOPB-9042' from b")
    const user = await server.openAs('pembina', '/kartu')
    await button('Batch 4 (3)')
    expect(screen.getByRole('button', { name: 'Mulai cetak (3 kartu)' })).toBeDisabled()
    expect(screen.getByText('Bisa dicetak setelah Batch 3 selesai.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^Batch 3Sedang dicetak sejak 27 Desember 2026/ }))
    await user.click(await button('Batalkan batch'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan batch' }))
    await button('Batch 3 (4)')
    expect(screen.getByRole('button', { name: 'Mulai cetak (4 kartu)' })).toBeEnabled()
  })
  it('KR-5 anak yang hadirnya kurang dari 4 kali ada di daftar sendiri', async () => {
    const user = await server.openAs('pembina', '/kartu')
    await user.click(await button('Hadir di Bawah 4 Kali (3)'))
    expect(rows()).toEqual([
      expect.stringMatching(/Kezia Gunadi.*Hadir 3 dari 4 kali/),
      expect.stringMatching(/Olivia Hartanto.*Hadir 3 dari 4 kali/),
      expect.stringMatching(/Theo Marcellino.*Hadir 0 dari 4 kali/),
    ])
    await user.click(screen.getByRole('link', { name: /Olivia Hartanto/ }))
    expect(await screen.findByText('Hadir 3 dari 4 kali yang dibutuhkan dalam 2 bulan terakhir.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lapor masalah kartu' })).toBeNull()
  })
  it('KR-2 membagikan kartu dari riwayat batch', async () => {
    const user = await server.openAs('pembina', '/kartu')
    await user.click(await button('Riwayat Batch (2)'))
    await user.click(await screen.findByRole('link', { name: /^Batch 2/ }))
    await heading('Batch 2')
    await user.click(await button('Belum diambil'))
    const waiting = () => screen.queryAllByRole('button', { name: /^Kartu .* sudah diambil$/ })
    const before = waiting().length
    await user.click(waiting()[0]!)
    await waitFor(() => expect(waiting()).toHaveLength(before - 1))
    expect(await server.query("select actor_role from public.card_events where kind = 'diambil' and at >= '2026-12-27'")).toEqual([{ actor_role: 'pembina' }])
  })
  it('KR-4, KR-7, dan KR-9 melaporkan kartu hilang dengan pembayarannya, lalu membatalkannya', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    const card = await screen.findByRole('region', { name: 'Kartu Anak' })
    expect(await within(card).findByRole('link', { name: 'di Batch 1' })).toBeInTheDocument()
    expect(await events()).toEqual([expect.stringMatching(/^Kartu diambilKak Aurel, 22 Februari 2026/), expect.stringMatching(/^Dicetak di Batch 1Kak Galuh, 15 Februari 2026/)])

    await user.click(within(card).getByRole('button', { name: 'Lapor masalah kartu' }))
    const form = within(screen.getByRole('dialog', { name: 'Lapor Kartu Abigail Wiryawan' }))
    expect(form.getByText('Rp20.000')).toBeInTheDocument()
    expect(form.getByLabelText('Tanggal bayar')).toHaveTextContent('Minggu, 27 Desember 2026')
    await user.click(form.getByRole('button', { name: 'Kirim laporan' }))
    expect(form.getAllByText('Pilih salah satu.')).toHaveLength(2)
    await user.click(form.getByRole('button', { name: 'Kartu hilang' }))
    await user.click(form.getByRole('button', { name: 'Transfer' }))
    await user.click(form.getByLabelText('Tanggal bayar'))
    expect(screen.getByRole('button', { name: 'Senin, 28 Desember 2026' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Minggu, 27 Desember 2026' }))
    await pickDate(user, 'Tanggal bayar', '2026-12-26')
    await user.click(form.getByRole('button', { name: 'Kirim laporan' }))
    expect(await within(card).findByText('Kartu hilang, menunggu dicetak ulang di Batch 3.')).toBeInTheDocument()
    expect((await events())[0]).toMatch(/^Kartu dilaporkan hilangRp20\.000 dibayar 26 Desember 2026 \(transfer\)Kak Aurel, 27 Desember 2026/)
    expect(await server.query("select r.reason, p.fee, p.paid_on::text, p.paid_with from public.card_requests r join public.card_payments p on p.id = r.payment_id where r.kid_id = 'KZTR-4821'")).toEqual([
      { reason: 'hilang', fee: 20000, paid_on: '2026-12-26', paid_with: 'transfer' },
    ])
    expect(within(card).queryByRole('switch')).toBeNull()

    await user.click(within(card).getByRole('button', { name: 'Batalkan laporan' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batalkan laporan' }))
    await within(card).findByRole('button', { name: 'Lapor masalah kartu' })
    expect((await events()).map((item) => item!.split('Kak Aurel')[0])).toEqual(expect.arrayContaining(['Laporan dibatalkan']))
    expect(await events()).toHaveLength(4)
  })
  it('KR-12 kartu yang salah nama dilaporkan tanpa pembayaran', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    const card = await screen.findByRole('region', { name: 'Kartu Anak' })
    await user.click(await within(card).findByRole('button', { name: 'Lapor masalah kartu' }))
    const form = within(screen.getByRole('dialog', { name: 'Lapor Kartu Abigail Wiryawan' }))
    await user.click(form.getByRole('button', { name: 'Nama di kartu salah' }))
    expect(form.getByText('Gratis')).toBeInTheDocument()
    expect(form.getByText('Abigail Wiryawan')).toBeInTheDocument()
    expect(form.getByRole('link', { name: 'Ubah data anak' })).toHaveAttribute('href', '/anak/KZTR-4821/ubah')
    expect(form.queryByLabelText('Tanggal bayar')).toBeNull()
    expect(form.queryByRole('button', { name: 'Cash' })).toBeNull()
    await user.click(form.getByRole('button', { name: 'Kirim laporan' }))
    expect(await within(card).findByText('Nama di kartu salah, menunggu dicetak ulang di Batch 3.')).toBeInTheDocument()
    expect((await events())[0]).toMatch(/^Nama di kartu dilaporkan salahKak Aurel, 27 Desember 2026/)
    expect(await server.query("select 1 from public.card_payments where kid_id = 'KZTR-4821'")).toEqual([])

    await server.openAs('pembina', '/kartu')
    await button('Batch 3 (5)')
    expect(rows()).toContainEqual(expect.stringMatching(/Abigail Wiryawan.*Nama di kartu salah, gratis/))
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
      expect.stringMatching(/^Kezia GunardiRp20\.000Kartu hilangDibayar 20 Desember 2026 \(cash\)Dicatat Kak Aurel, 20 Desember 2026 pukul 10\.15$/),
      expect.stringMatching(/^Petra NugrahaRp20\.000Kartu rusakDibayar 19 Desember 2026 \(transfer\)/),
    ])
    for (const closed of document.querySelectorAll('details')) closed.open = true
    expect(inside('Tidak Masuk Batch')).toEqual([
      expect.stringMatching(/^Calista DarmadiRp20\.000.*Dicatat Kak Galuh.*Laporannya dibatalkan, jadi tidak dihitung$/),
    ])

    await choose(user, 'Urutkan', 'Batch terlama')
    await waitFor(() => expect(batches().map((item) => item!.split('Rp')[0])).toEqual(['Batch 2', 'Batch 3', 'Tidak Masuk Batch']))
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await choose(user, 'Batch', /^Batch 3/)
    await user.click(screen.getByRole('button', { name: 'Lihat 2 pembayaran' }))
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
  it('KR-8 melihat dan membagikan gambar satu kartu', async () => {
    const user = await server.openAs('pembina', '/anak/KZTR-4821')
    await user.click(await button('Lihat kartu'))
    expect(await screen.findByRole('img', { name: 'Kartu Abigail Wiryawan dengan QR KZTR-4821' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bagikan' }))
    await waitFor(() => expect(made.saved).toHaveBeenCalledWith(expect.any(File), 'Kartu Abigail Wiryawan.png'))
  })
  it('gagal membuat PDF diberi tahu dan bisa dicoba lagi', async () => {
    made.pdf.mockRejectedValueOnce(new Error('putus'))
    const user = await server.openAs('pembina', `/kartu/${await batchId(1)}`)
    await user.click(await button('Unduh PDF'))
    expect(await screen.findByText(/^Kartunya belum bisa dibuat/)).toBeInTheDocument()
    await user.click(await button('Unduh PDF'))
    await waitFor(() => expect(made.saved).toHaveBeenCalledOnce())
  })
  it('FU-1 daftar kartu yang belum diambil bisa dipilih per batch', async () => {
    const user = await server.openAs('pembina', '/follow-up?daftar=kartu')
    await user.click(await button('Filter'))
    await user.click(screen.getByRole('button', { name: /^Batch 1 \(/ }))
    await user.click(screen.getByRole('button', { name: /^Lihat \d+ anak$/ }))
    const expected = await server.query<{ name: string }>(
      `select k.name from public.kids k join public.card_prints p on p.kid_id = k.id join public.card_batches b on b.id = p.batch_id
       where b.number = 1 and not k.card_delivered order by lower(k.name)`,
    )
    expect(screen.getAllByRole('listitem').filter((item) => item.textContent!.includes('Batch 1'))).toHaveLength(expected.length)
    expect(screen.queryByText('Batch 2', { selector: 'span' })).toBeNull()
  })
})
