import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const LIVE = isArcadia ? 'Ibadah Anak Pagi' : 'Ibadah Reguler II'
const OTHER = isArcadia ? 'Menara Doa' : 'Ibadah Reguler I'
let server: TestServer
let serviceId: string
beforeEach(async () => {
  server = await startServer()
  serviceId = await server.serviceId(LIVE)
})
const attend = async (name: string, service: string) =>
  server.query("insert into public.attendance (service_id, kid_id, method) select $1, id, 'Manual' from public.kids where name = $2", [await server.serviceId(service), name])
const names = () => screen.getAllByRole('listitem').map((item) => within(item).getByRole('link').querySelector('.font-extrabold')!.textContent)

describe('Daftar kehadiran', () => {
  beforeEach(async () => {
    await server.setClock('12:00')
  })

  it('AB-10 yang terbaru di atas', async () => {
    await server.openAs('pembina', `/absen/${serviceId}`)
    await screen.findByText(/^Absen ditutup/)
    expect(names()).toEqual(
      isArcadia ? ['Nathanael Oentoro', 'Ivana Setiabudi', 'Filemon Adiputra', 'Benaya Kurnia'] : ['Kezia Gunardi', 'Abigail Wiryawan'],
    )
  })

  it('AB-11 semua yang belum absen menurut nama', async () => {
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    const absent = (await server.query<{ name: string }>(
      'select name from public.kids where id not in (select kid_id from public.attendance where service_id = $1) order by name',
      [serviceId],
    )).map((kid) => kid.name)
    await user.click(await screen.findByRole('button', { name: `Tidak Hadir ${absent.length}` }))
    expect(names()).toEqual(absent)
  })

  it('AB-12 yang hadir di kegiatan lain diberi keterangan dan dihitung terpisah', async () => {
    if (isArcadia) await attend('Calista Darmadi', OTHER)
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    await user.click(await screen.findByRole('button', { name: /^Tidak Hadir \d/ }))
    const row = (await screen.findAllByText(isArcadia ? 'Hadir di Menara Doa 15.00' : 'Hadir di Ibadah Reguler I 07.30'))[0]!.closest('li')!
    expect(within(row).getByText(isArcadia ? 'Calista Darmadi' : 'Dominic Suryanto')).toBeInTheDocument()
    const counts = screen.getAllByRole('definition').map((item) => item.textContent)
    const absent = Number(/\d+/.exec(screen.getByRole('button', { name: /^Tidak Hadir \d/ }).textContent!)![0])
    expect(counts).toEqual(isArcadia ? [String(absent - 1), '1'] : [String(absent - 3), '3'])
  })

  it('bisa dicari', async () => {
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    await user.click(await screen.findByRole('button', { name: /^Tidak Hadir \d/ }))
    await user.type(screen.getByRole('searchbox'), 'calista')
    await waitFor(() => expect(names()).toEqual(['Calista Darmadi']))
  })
})

it('selama absen dibuka, yang baru absen pindah dari Belum Hadir ke Hadir', async () => {
  const user = await server.openAs('pembina', `/absen/${serviceId}`)
  await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
  const count = () => Number(/\d+/.exec(screen.getByRole('button', { name: /^Belum Hadir \d/ }).textContent!)![0])
  await screen.findByRole('button', { name: /^Belum Hadir \d/ })
  const before = count()
  await user.click(await screen.findByRole('button', { name: /^Dominic Suryanto/ }))
  expect(count()).toBe(before - 1)
})

it('absen dari HP lain muncul sendiri', async () => {
  await server.openAs('pembina', `/absen/${serviceId}`)
  await screen.findByText(new RegExp(`, ${isArcadia ? 4 : 2} anak hadir`))
  await attend('Dominic Suryanto', LIVE)
  expect(await screen.findByText(new RegExp(`, ${isArcadia ? 5 : 3} anak hadir`), {}, { timeout: 7000 })).toBeInTheDocument()
})
