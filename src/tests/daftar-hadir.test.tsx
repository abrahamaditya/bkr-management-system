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
const names = () => screen.getAllByRole('listitem').map((item) => within(item).getByRole('link').querySelector('.row-title')!.textContent)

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

  it('ID anak ditulis di bawah namanya, di yang hadir dan yang tidak hadir', async () => {
    const ids = new Map((await server.query<{ id: string; name: string }>('select id, name from public.kids')).map((kid) => [kid.name, kid.id]))
    const check = () => {
      const titles = screen.getAllByRole('listitem').map((item) => item.querySelector('.row-title')!)
      expect(titles.length).toBeGreaterThan(1)
      expect(titles.map((title) => title.nextElementSibling!.textContent)).toEqual(titles.map((title) => ids.get(title.textContent!)))
    }
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    await screen.findByText(/^Absen ditutup/)
    check()
    await user.click(screen.getByRole('button', { name: /^Tidak Hadir \d/ }))
    check()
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

  it('AB-13 dan AB-14 yang perlu dibereskan ditulis di bawah namanya dan bisa disaring', async () => {
    if (isArcadia) await attend('Dominic Suryanto', LIVE)
    else await attend('Ivana Setiabudi', LIVE)
    const user = await server.openAs('pembina', `/absen/${serviceId}`)
    const row = (name: string) => screen.getAllByRole('listitem').find((item) => item.textContent!.includes(name))!
    const lacking = isArcadia ? 'Dominic Suryanto' : 'Kezia Gunardi'
    await waitFor(() => expect(row(lacking)).toHaveTextContent('Data belum lengkap'))
    expect(row(isArcadia ? 'Ivana Setiabudi' : 'Abigail Wiryawan')).not.toHaveTextContent(/belum/)
    if (!isArcadia) expect(row('Ivana Setiabudi')).toHaveTextContent('Kartu belum diambil')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const sheet = within(screen.getByRole('dialog', { name: 'Filter' }))
    expect(sheet.queryAllByRole('heading', { name: 'Kartu' })).toHaveLength(isArcadia ? 0 : 1)
    await user.click(sheet.getByRole('button', { name: /^Data belum lengkap/ }))
    await user.click(sheet.getByRole('button', { name: 'Lihat 1 Anak' }))
    // Label filter yang dipakai juga berupa daftar, jadi yang dihitung hanya baris anaknya.
    await waitFor(() => expect([...document.querySelectorAll('li a .row-title')].map((name) => name.textContent)).toEqual([lacking]))
  })

  it('AN-9 anak yang dihapus tetap ada di daftar hadir, tanpa tautan dan tombol batal', async () => {
    const [kid] = await server.query<{ id: string; name: string; n: number }>(
      `select k.id, k.name, (select count(*)::int from public.attendance where service_id = $1) as n
       from public.attendance a join public.kids k on k.id = a.kid_id where a.service_id = $1 order by a.attended_at limit 1`, [serviceId])
    await server.query('delete from public.kids where id = $1', [kid!.id])
    await server.openAs('pembina', `/absen/${serviceId}`)
    expect(await screen.findByRole('button', { name: `Hadir ${kid!.n}` })).toBeInTheDocument()
    const row = screen.getAllByRole('listitem').find((item) => item.textContent!.includes(kid!.name))!
    expect(row).toHaveTextContent('Data anak sudah dihapus')
    expect(within(row).queryByRole('link')).toBeNull()
    expect(within(row).queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Batalkan absen / })).toHaveLength(kid!.n - 1)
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

it('di laptop yang sudah hadir ada di panel sendiri, dengan jam di depan namanya', async () => {
  const user = await server.openAs('pembina', `/absen/${serviceId}`)
  await user.click(await screen.findByRole('tab', { name: 'Cari Nama' }))
  await user.click(await screen.findByRole('button', { name: /^Dominic Suryanto/ }))
  const panel = within((await screen.findByRole('heading', { name: 'Daftar Kehadiran' })).closest('aside')!)
  const cancel = await panel.findByRole('button', { name: 'Batalkan absen Dominic Suryanto' })
  expect(cancel.closest('li')).toHaveTextContent(/^\d\d\.\d\d.*Dominic Suryanto/)
  await user.click(panel.getByRole('button', { name: /^Belum Hadir \d/ }))
  expect(panel.queryByText('Dominic Suryanto')).toBeNull()
})

it('absen dari HP lain muncul sendiri', async () => {
  await server.openAs('pembina', `/absen/${serviceId}`)
  await screen.findByText(new RegExp(`, ${isArcadia ? 4 : 2} anak hadir`))
  await attend('Dominic Suryanto', LIVE)
  expect(await screen.findByText(new RegExp(`, ${isArcadia ? 5 : 3} anak hadir`), {}, { timeout: 7000 })).toBeInTheDocument()
})
