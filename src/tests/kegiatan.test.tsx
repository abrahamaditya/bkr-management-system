import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, pickTime, startServer, type TestServer } from '../test/app'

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
    expect(screen.getByLabelText('Jam mulai')).toHaveTextContent('18.30')
    expect(screen.getByText('Absen dibuka 18.00 dan ditutup 20.15.')).toBeInTheDocument()
    await pickTime(user, 'Jam mulai', '19:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: /^Ibadah Reguler VI19\.00/ })).toBeInTheDocument()
  })
  it('KG-2 dan KG-10 nama sendiri, yang sama persis ditolak', async () => {
    const add = async () => {
      const user = await server.openAs('pembina', '/kegiatan/baru')
      await user.click(await button('Lainnya'))
      await user.type(screen.getByLabelText('Tulis nama kegiatan'), 'Natal Anak')
      await pickTime(user, 'Jam mulai', '16:00')
      await user.click(screen.getByRole('button', { name: 'Simpan' }))
    }
    await add()
    expect(await screen.findByRole('link', { name: /^Natal Anak16\.00/ })).toBeInTheDocument()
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
    await user.click(screen.getByRole('button', { name: `Lihat ${expected!.n} kegiatan` }))

    const links = () => screen.getAllByRole('link', { name: new RegExp(`^${MAIN}`) })
    expect(links()).toHaveLength(expected!.n)
    await choose(user, 'Urutkan', 'Hadir paling banyak')
    expect(links()[0]).toHaveTextContent(`${expected!.most} anak hadir`)
    await user.click(screen.getByRole('button', { name: `Hapus filter Nama Kegiatan: ${MAIN}` }))
    expect(screen.queryByRole('button', { name: /^Hapus filter Nama/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Hapus filter Bulan: November 2026' })).toBeInTheDocument()
  })
  it('KG-7 mengubah jam', async () => {
    const user = await server.openAs('pembina', `/kegiatan/${await server.serviceId(LIVE)}/ubah`)
    await screen.findByLabelText('Jam mulai')
    await pickTime(user, 'Jam mulai', '10:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: new RegExp(`^${LIVE}10\\.00`) })).toBeInTheDocument()
  })
  it.runIf(isArcadia)('PO-4 memberi tahu kalau poin akan pindah kategori', async () => {
    const user = await server.openAs('pembina', `/kegiatan/${await server.serviceId(LIVE)}/ubah`)
    await user.click(await button('Menara Doa'))
    expect(screen.getByText('10 poin dari 4 anak yang hadir akan pindah ke Menara Doa.')).toBeInTheDocument()
  })
  it('AK-5 dan KG-8 hanya superadmin yang menghapus, dengan jumlah absen yang hilang', async () => {
    const id = await server.serviceId(LIVE)
    await server.openAs('pembina', `/kegiatan/${id}/ubah`)
    await button('Simpan')
    expect(screen.queryByRole('button', { name: 'Hapus kegiatan' })).not.toBeInTheDocument()

    const user = await server.openAs('superadmin', `/kegiatan/${id}/ubah`)
    await user.click(await button('Hapus kegiatan'))
    const dialog = within(screen.getByRole('dialog', { name: `Hapus ${LIVE}?` }))
    expect(
      dialog.getByText(
        `Absen ${isArcadia ? '4 anak ikut terhapus, dan poin mereka masing-masing berkurang 10' : '2 anak ikut terhapus'}. Data yang dihapus tidak bisa dikembalikan.`,
      ),
    ).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Hapus kegiatan' }))
    expect(await heading('Kegiatan')).toBeInTheDocument()
    expect(await server.query('select 1 from public.services where id = $1', [id])).toEqual([])
  })
  it.runIf(isArcadia)('PR-4 kegiatan di periode yang sudah ditutup tidak bisa diubah', async () => {
    const user = await server.openAs('superadmin', '/kegiatan')
    await screen.findByRole('link', { name: /^Ubah Menara Doa/ })
    await choose(user, 'Pilih periode', '2025-26')
    expect(await screen.findAllByLabelText('Periode sudah ditutup')).not.toHaveLength(0)
    expect(screen.queryByRole('link', { name: /^Ubah/ })).not.toBeInTheDocument()
    await server.openAs('superadmin', `/kegiatan/${await server.serviceId(MAIN, '2025-11-09')}/ubah`)
    expect(await screen.findByText(/^Kegiatan ini milik periode 2025-26/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
  })
})
