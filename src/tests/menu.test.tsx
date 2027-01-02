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
    .map((group) => [group.getAttribute('aria-label') ?? '', ...within(group).queryAllByRole('link').map((link) => link.textContent)])

/** Semua menu. Di laptop, Pengaturan ada di kotak akun, jadi tidak ikut kelompok terakhir. */
const SIDEBAR: Record<Role, string[][]> = isArcadia
  ? {
      pembina: [['', 'Hari Ini', 'Kegiatan'], ['Anak', 'Daftar Anak', 'Peringkat'], ['Pembina', 'Daftar Pembina'], ['', 'Pengaturan']],
      superadmin: [['', 'Hari Ini', 'Kegiatan', 'Rekap'], ['Anak', 'Daftar Anak', 'Peringkat'], ['Pembina', 'Daftar Pembina', 'Akun dan Peran1'], ['', 'Tutup Periode', 'Pengaturan']],
    }
  : {
      pembina: [
        ['', 'Hari Ini', 'Kegiatan'],
        ['Anak', 'Daftar Anak', 'Penggembalaan', 'Kartu Anak'],
        ['Pembina', 'Jadwal Saya', 'Jadwal Pelayanan', 'Daftar Pembina'],
        ['', 'Pengaturan'],
      ],
      superadmin: [
        ['', 'Hari Ini', 'Kegiatan', 'Rekap'],
        ['Anak', 'Daftar Anak', 'Penggembalaan', 'Kartu Anak'],
        ['Pembina', 'Jadwal Saya', 'Jadwal Pelayanan', 'Daftar Pembina', 'Akun dan Peran1'],
        ['', 'Pengaturan'],
      ],
    }

describe.each(['pembina', 'superadmin'] as const)('Menu untuk %s', (role) => {
  it('di laptop dikelompokkan di samping, dengan akun, Pengaturan, dan Keluar di bawahnya', async () => {
    setWide(true)
    const path = role === 'superadmin' ? '/rekap' : '/pembina'
    const label = role === 'superadmin' ? 'Rekap' : 'Daftar Pembina'
    await server.openAs(role, path)
    const menu = await nav()
    const groups = SIDEBAR[role].map((group) => group.filter((name) => name !== 'Pengaturan')).filter((group) => group.length > 1)
    await waitFor(() => expect(groupsIn(menu, 'group')).toEqual(groups))
    expect(within(menu).queryByRole('link', { name: 'Absen' })).toBeNull()
    expect(within(menu).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
    const account = within(within(menu).getByRole('region', { name: 'Akun' }))
    expect(account.getByRole('link', { name: 'Pengaturan' })).toHaveAttribute('href', '/pengaturan')
    expect(account.getByRole('button', { name: 'Keluar' })).toBeInTheDocument()
  })

  it('di HP ada lima tombol, dan halaman Menu berisi sisanya dengan kelompok yang sama', async () => {
    setWide(false)
    await server.openAs(role, '/menu')
    await heading('Menu')
    const bar = await nav()
    const badge = role === 'superadmin' ? '1' : ''
    await waitFor(() => expect(within(bar).getAllByRole('link').map((link) => link.textContent)).toEqual(['Hari Ini', 'Anak', 'Absen', 'Kegiatan', `${badge}Menu`]))
    // Jadwal Saya adalah tab di halaman Kegiatan.
    const inBar = ['Hari Ini', 'Kegiatan', 'Jadwal Saya', 'Daftar Anak']
    const main = screen.getByRole('main')
    const links = within(main).getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(SIDEBAR[role].flatMap(([, ...items]) => items).filter((name) => !inBar.includes(name)))
    // Kelompok yang semua isinya sudah ada di bawah layar tidak tampil sebagai judul kosong.
    const titled = SIDEBAR[role].map(([title, ...items]) => [title, ...items.filter((name) => !inBar.includes(name))]).filter(([title, ...items]) => title && items.length > 0)
    expect(groupsIn(main, 'region').filter(([title]) => title && title !== 'Akun')).toEqual(titled)
    expect(within(main).getByRole('button', { name: 'Keluar' })).toBeInTheDocument()
  })
})

describe('Navigasi di HP', () => {
  beforeEach(() => void setWide(false))
  const active = async () => within(await nav()).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page').map((link) => link.textContent)

  it('halaman yang dibuka dari Menu menyalakan tombol Menu dan bisa kembali', async () => {
    const user = await server.openAs('superadmin', '/rekap')
    await heading('Rekap')
    expect(await active()).toEqual(['1Menu'])
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(await heading('Menu')).toBeInTheDocument()
  })
  it('halaman yang ada di bawah layar menyalakan tombolnya sendiri, tanpa tombol kembali', async () => {
    for (const [path, title, tab] of [['/', /^Shalom/, 'Hari Ini'], ['/anak', 'Daftar Anak', 'Anak'], ['/kegiatan', 'Kegiatan', 'Kegiatan']] as const) {
      await server.openAs('pembina', path)
      await heading(title)
      expect(await active()).toEqual([tab])
      expect(screen.queryByRole('button', { name: 'Kembali' })).toBeNull()
    }
  })
  it('kembali dari layar absen ke Kegiatan dengan pencariannya masih terpasang', async () => {
    const word = isArcadia ? 'Pagi' : 'English'
    const user = await server.openAs('pembina', `/kegiatan?cari=${word}`)
    expect(await screen.findByRole('searchbox', { name: 'Cari nama kegiatan' })).toHaveValue(word)
    const main = screen.getByRole('main')
    const found = isArcadia ? /Ibadah Anak Pagi/ : /English Service/
    const services = () => within(main).getAllByRole('link', { name: /^\d\d\.\d\d/ })
    await waitFor(() => expect(services().every((link) => found.test(link.textContent!))).toBe(true))
    await user.click(services()[0]!)
    await user.click(await screen.findByRole('button', { name: 'Kembali' }))
    expect(await screen.findByRole('searchbox', { name: 'Cari nama kegiatan' })).toHaveValue(word)
  })
  it('Hari Ini punya pintasan sesuai cabang dan peran, dan semuanya membuka halaman yang ada', async () => {
    await server.openAs('pembina', '/')
    const shortcuts = within(await screen.findByRole('navigation', { name: 'Pintasan' })).getAllByRole('link')
    expect(shortcuts.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(
      isArcadia
        ? [['Tambah Anak', '/anak/baru'], ['Tambah Kegiatan', '/kegiatan/baru'], ['Peringkat', '/peringkat']]
        : [['Tambah Anak', '/anak/baru'], ['Jadwal Pelayanan', '/jadwal']],
    )
    for (const link of shortcuts) {
      await server.openAs('pembina', link.getAttribute('href')!)
      expect((await screen.findAllByRole('heading', { level: 1 }))[0]).not.toHaveTextContent('Shalom')
    }
  })
})

describe('Kegiatan dan Jadwal Saya', () => {
  const views = () => screen.queryByRole('group', { name: 'Pilih tampilan' })
  it.skipIf(isArcadia)('di HP satu halaman dengan dua tab', async () => {
    setWide(false)
    const user = await server.openAs('pembina', '/kegiatan?cari=English')
    await heading('Kegiatan')
    expect(within(views()!).getAllByRole('button').map((tab) => [tab.textContent, tab.getAttribute('aria-pressed')])).toEqual([['Semua Kegiatan', 'true'], ['Jadwal Saya', 'false']])
    await user.click(within(views()!).getByRole('button', { name: 'Jadwal Saya' }))
    expect(await screen.findByText('Hari ini')).toBeInTheDocument()
    expect(await heading('Kegiatan')).toBeInTheDocument()
    expect(within(await nav()).getByRole('link', { name: 'Kegiatan' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: 'Kembali' })).toBeNull()
    await user.click(within(views()!).getByRole('button', { name: 'Semua Kegiatan' }))
    expect(await screen.findByRole('searchbox', { name: 'Cari nama kegiatan' })).toHaveValue('English')
  })
  it.runIf(isArcadia)('di Arcadia tidak ada tabnya', async () => {
    setWide(false)
    await server.openAs('pembina', '/kegiatan')
    await screen.findByRole('searchbox', { name: 'Cari nama kegiatan' })
    expect(views()).toBeNull()
  })
  it('di laptop tanpa tab, dan layar absen menyalakan Kegiatan di samping', async () => {
    setWide(true)
    const user = await server.openAs('pembina', '/kegiatan')
    await screen.findByRole('searchbox', { name: 'Cari nama kegiatan' })
    expect(views()).toBeNull()
    await user.click(within(screen.getByRole('main')).getAllByRole('link', { name: /^\d\d\.\d\d/ })[0]!)
    await screen.findByRole('button', { name: 'Kembali' })
    expect(within(await nav()).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page').map((link) => link.textContent)).toEqual(['Kegiatan'])
  })
})

describe('Tugas Kakak di Hari Ini', () => {
  beforeEach(() => void setWide(true))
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
    expect(card).toHaveTextContent('Minggu 27 DesemberTugas Kakak BerikutnyaHari ini')
    expect(card).toHaveTextContent('Ibadah Reguler IIDoa persiapan 09.0009.30WL 1Memimpin pujian penyembahanWL 2Memimpin pujian penyembahan')
    expect(card).toHaveTextContent('Dress CodeColorful')
    await user.click(within(card).getByRole('link', { name: 'Lihat Semua Jadwal Saya' }))
    expect(await heading('Jadwal Saya')).toBeInTheDocument()
  })
  it.skipIf(isArcadia)('HI-5 ibadah yang sudah selesai dilewati, lalu yang berikutnya tampil', async () => {
    await server.query("update public.roster_entries e set day = '2027-01-03' from public.roster_rows r where r.id = e.row_id and r.name = 'WL 2' and e.day = '2026-12-27'")
    await server.publishRoster('2027-01')
    await server.setClock('13:00')
    await server.openAs('superadmin', '/')
    const card = await duty()
    expect(card).toHaveTextContent('Minggu 3 JanuariTugas Kakak Berikutnya7 hari lagiIbadah Reguler IIDoa persiapan 09.0009.30WL 2')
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
