import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../auth/session'
import { branch } from '../config/current'
import { heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const setWide = (wide: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }))
const nav = () => screen.findByRole('navigation', { name: 'Menu utama' })
/** Nama setiap kelompok beserta isinya. Kelompok tanpa judul ditulis kosong. */
const groupsIn = (parent: HTMLElement, role: 'group' | 'region') =>
  within(parent)
    .getAllByRole(role)
    .map((group) => [group.getAttribute('aria-label') ?? '', ...within(group).getAllByRole('link').map((link) => link.textContent)])

const SIDEBAR: Record<Role, string[][]> = isArcadia
  ? {
      pembina: [['', 'Hari Ini', 'Kegiatan', 'Laporan'], ['Anak', 'Daftar Anak', 'Peringkat'], ['Pembina', 'Daftar Pembina'], ['', 'Pengaturan']],
      superadmin: [['', 'Hari Ini', 'Kegiatan', 'Laporan'], ['Anak', 'Daftar Anak', 'Peringkat'], ['Pembina', 'Daftar Pembina', 'Akun dan Peran1'], ['', 'Tutup Periode', 'Pengaturan']],
    }
  : {
      pembina: [
        ['', 'Hari Ini', 'Kegiatan', 'Laporan'],
        ['Anak', 'Daftar Anak', 'Penggembalaan', 'Follow Up', 'Kartu Anak'],
        ['Pembina', 'Jadwal Saya', 'Jadwal Pelayanan', 'Daftar Pembina'],
        ['', 'Pengaturan'],
      ],
      superadmin: [
        ['', 'Hari Ini', 'Kegiatan', 'Laporan'],
        ['Anak', 'Daftar Anak', 'Penggembalaan', 'Follow Up', 'Kartu Anak'],
        ['Pembina', 'Jadwal Saya', 'Jadwal Pelayanan', 'Daftar Pembina', 'Koordinator Ibadah', 'Akun dan Peran1'],
        ['', 'Pengaturan'],
      ],
    }

describe.each(['pembina', 'superadmin'] as const)('Menu untuk %s', (role) => {
  it('di laptop dikelompokkan di samping, dengan akun di bawahnya', async () => {
    setWide(true)
    await server.openAs(role, '/laporan')
    const menu = await nav()
    await waitFor(() => expect(groupsIn(menu, 'group')).toEqual(SIDEBAR[role]))
    expect(within(menu).getByRole('link', { name: 'Absen' })).toHaveAttribute('href', '/absen')
    expect(within(menu).getByRole('link', { name: 'Laporan' })).toHaveAttribute('aria-current', 'page')
    expect(within(within(menu).getByRole('region', { name: 'Akun' })).getByRole('button', { name: 'Keluar' })).toBeInTheDocument()
  })

  it('di HP ada lima tombol, dan halaman Menu berisi sisanya dengan kelompok yang sama', async () => {
    setWide(false)
    await server.openAs(role, '/menu')
    await heading('Menu')
    const bar = await nav()
    const badge = role === 'superadmin' ? '1' : ''
    await waitFor(() => expect(within(bar).getAllByRole('link').map((link) => link.textContent)).toEqual(['Hari Ini', 'Anak', 'Absen', 'Kegiatan', `${badge}Menu`]))
    const inBar = ['Hari Ini', 'Kegiatan', 'Daftar Anak']
    const main = screen.getByRole('main')
    const links = within(main).getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(SIDEBAR[role].flatMap(([, ...items]) => items).filter((name) => !inBar.includes(name)))
    for (const [title, ...items] of SIDEBAR[role].filter(([name]) => name))
      expect(within(within(main).getByRole('region', { name: title })).getAllByRole('link').map((link) => link.textContent)).toEqual(items.filter((name) => !inBar.includes(name)))
    expect(within(main).getByRole('button', { name: 'Keluar' })).toBeInTheDocument()
  })
})

describe('Navigasi di HP', () => {
  beforeEach(() => void setWide(false))
  const active = async () => within(await nav()).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page').map((link) => link.textContent)

  it('halaman yang dibuka dari Menu menyalakan tombol Menu dan bisa kembali', async () => {
    const user = await server.openAs('pembina', '/laporan')
    await heading('Laporan')
    expect(await active()).toEqual(['Menu'])
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(await heading('Menu')).toBeInTheDocument()
  })
  it('halaman yang ada di bawah layar menyalakan tombolnya sendiri, tanpa tombol kembali', async () => {
    for (const [path, title, tab] of [['/', /^Halo/, 'Hari Ini'], ['/anak', 'Daftar Anak', 'Anak'], ['/kegiatan', 'Kegiatan', 'Kegiatan']] as const) {
      await server.openAs('pembina', path)
      await heading(title)
      expect(await active()).toEqual([tab])
      expect(screen.queryByRole('button', { name: 'Kembali' })).toBeNull()
    }
  })
  it('Hari Ini punya empat pintasan sesuai cabang, dan semuanya membuka halaman yang ada', async () => {
    await server.openAs('pembina', '/')
    const shortcuts = within(await screen.findByRole('navigation', { name: 'Pintasan' })).getAllByRole('link')
    expect(shortcuts.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(
      isArcadia
        ? [['Tambah Anak', '/anak/baru'], ['Tambah Kegiatan', '/kegiatan/baru'], ['Peringkat', '/peringkat'], ['Laporan', '/laporan']]
        : [['Tambah Anak', '/anak/baru'], ['Anak Saya', '/penggembalaan'], ['Follow Up', '/follow-up'], ['Jadwal', '/jadwal']],
    )
    for (const link of shortcuts) {
      await server.openAs('pembina', link.getAttribute('href')!)
      expect((await screen.findAllByRole('heading', { level: 1 }))[0]).not.toHaveTextContent('Halo')
    }
  })
})

describe('Tugas Kakak di Hari Ini', () => {
  const duty = () => screen.findByRole('region', { name: 'Tugas Kakak Berikutnya' })
  it.runIf(isArcadia)('tidak ada di Arcadia, dan jadwalnya tidak diminta', async () => {
    await server.openAs('pembina', '/')
    await heading('3 Kegiatan Hari Ini')
    expect(screen.queryByRole('region', { name: 'Tugas Kakak Berikutnya' })).toBeNull()
    expect(server.calls.some((call) => call.includes('my_roster'))).toBe(false)
  })
  it.skipIf(isArcadia)('HI-5 menyebut setiap tugas dengan ibadah, jam, dan doa persiapannya, lalu membuka Jadwal Saya', async () => {
    const user = await server.openAs('superadmin', '/')
    const card = await duty()
    expect(card).toHaveTextContent('Minggu, 27 Desember 2026Hari ini')
    expect(card).toHaveTextContent('09.30Ibadah Reguler IIWL 1Memimpin pujian penyembahanWL 2Memimpin pujian penyembahanDoa persiapan pukul 09.00')
    expect(card).toHaveTextContent('Dress code: Colorful')
    await user.click(within(card).getByRole('link', { name: 'Lihat semua jadwal saya' }))
    expect(await heading('Jadwal Saya')).toBeInTheDocument()
  })
  it.skipIf(isArcadia)('HI-5 ibadah yang sudah selesai dilewati, lalu yang berikutnya tampil', async () => {
    await server.query("update public.roster_entries e set day = '2027-01-03' from public.roster_rows r where r.id = e.row_id and r.name = 'WL 2' and e.day = '2026-12-27'")
    await server.publishRoster('2027-01')
    await server.setClock('13:00')
    await server.openAs('superadmin', '/')
    const card = await duty()
    expect(card).toHaveTextContent('Minggu, 3 Januari 20277 hari lagi09.30Ibadah Reguler IIWL 2')
    expect(card).not.toHaveTextContent('WL 1')
  })
  it.skipIf(isArcadia)('HI-5 hilang kalau tidak ada tugas', async () => {
    await server.query('delete from public.roster_entries')
    await server.openAs('superadmin', '/')
    await heading('6 Kegiatan Hari Ini')
    await waitFor(() => expect(server.calls.some((call) => call.includes('my_roster'))).toBe(true))
    expect(screen.queryByRole('region', { name: 'Tugas Kakak Berikutnya' })).toBeNull()
  })
})
