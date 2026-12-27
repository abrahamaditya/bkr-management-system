import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { DRAFTS_KEY } from '../data/cache-key'
import { heading, startServer, type TestServer } from '../test/app'

const made = vi.hoisted(() => ({ service: vi.fn(), offering: vi.fn(), saved: vi.fn() }))
vi.mock('../report/service-pdf', () => ({ serviceReportPdf: made.service, offeringPdf: made.offering }))
vi.mock('../lib/download', () => ({ saveFile: made.saved }))

const FIRST = 'Ibadah Reguler I'
const STROKES = 'M100 100L200 200L300 100L400 200L500 120L620 240'
type User = ReturnType<typeof userEvent.setup>
let server: TestServer
beforeEach(async () => {
  server = await startServer()
  vi.clearAllMocks()
  made.service.mockReturnValue(new Blob(['pdf']))
  made.offering.mockReturnValue(new Blob(['pdf']))
})

/** Pembina contoh (Aurelia Mahesti) menjadi pengurus ibadah pertama. */
const appoint = (post = 'koordinator', helper = 'Aurelia Mahesti', service = FIRST) =>
  server.query('insert into public.report_posts (service_name, post, helper_id) select $1, $2, id from public.helpers where name = $3', [service, post, helper])
const pathOf = async (name = FIRST) => `/kegiatan/${await server.serviceId(name)}/laporan`
const stored = async (name = FIRST) =>
  (await server.query<{ status: string; offering: number | null; content: { classes: { name: string; kids: number | null }[]; companions: number | null; tasks: { name: string; served: { id: string | null; name: string }[] }[] } }>(
    'select r.status, r.offering::integer as offering, r.content from public.service_reports r join public.services s on s.id = r.service_id where s.name = $1', [name]))[0]
const kidsBoxes = () => screen.getAllByLabelText(/^Jumlah anak /)
const dialog = (name: string | RegExp) => within(screen.getByRole('dialog', { name }))

async function pickCounter(user: User, name = 'Bramantyo Wijana') {
  await user.click(within(screen.getByRole('region', { name: 'Persembahan' })).getByRole('button', { name: 'Belum diisi' }))
  await user.click(dialog('Hitung Persembahan').getByRole('checkbox', { name }))
  await user.click(dialog('Hitung Persembahan').getByRole('button', { name: 'Simpan' }))
}
async function fill(user: User) {
  await screen.findByRole('region', { name: 'Jumlah Anak' })
  for (const [i, box] of kidsBoxes().entries()) await user.type(box, String(i + 2))
  await user.type(screen.getByLabelText('Jumlah pendamping'), '4')
  await user.type(screen.getByLabelText('Jumlah persembahan'), '1250000')
  await pickCounter(user)
}
/** Dua garis di bidang tanda tangan. Di jsdom ukuran bidangnya harus disebut sendiri. */
function draw() {
  const pad = screen.getByRole('img', { name: 'Tulis tanda tangan di sini' })
  pad.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 400 }) as DOMRect
  pad.setPointerCapture = () => {}
  fireEvent.pointerDown(pad, { clientX: 100, clientY: 100 })
  for (const [clientX, clientY] of [[200, 200], [300, 100], [400, 200], [500, 120], [620, 240]]) fireEvent.pointerMove(pad, { clientX, clientY })
  fireEvent.pointerUp(pad)
}

describe.skipIf(!branch.features.serviceReport)('Laporan ibadah', () => {
  it('LI-6 yang belum diisi disebut satu per satu, dan laporannya belum terkirim', async () => {
    await appoint('wakil')
    const user = await server.openAs('pembina', await pathOf())
    await user.click(await screen.findByRole('button', { name: 'Kirim ke koordinator' }))
    const alert = (await screen.findByText('Yang belum diisi:')).parentElement!
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      ...kidsBoxes().map((box) => box.getAttribute('aria-label')), 'Jumlah pendamping', 'Jumlah persembahan', 'Nama kakak yang menghitung persembahan',
    ])
    expect((await stored())?.status).not.toBe('menunggu')
  })

  it('LI-7 isian tersimpan sendiri, dan selisihnya dengan absen di aplikasi disebut', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await screen.findByText('Di aplikasi 3 anak yang diabsen.')
    await user.type(kidsBoxes()[0]!, '12')
    expect(screen.getByText('Di aplikasi 3 anak yang diabsen, jadi hitungan manual lebih banyak 9.')).toBeInTheDocument()
    expect(await screen.findByText(/^Tersimpan otomatis pukul/, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(await stored()).toMatchObject({ status: 'draf', content: { classes: [{ kids: 12 }, { kids: null }] } })
    expect(localStorage.getItem(DRAFTS_KEY)).toBeNull()
  })

  it('LI-7 isian tidak hilang waktu sinyal putus, dan terkirim setelah tersambung', async () => {
    await appoint()
    const path = await pathOf()
    const user = await server.openAs('pembina', path)
    await screen.findByRole('region', { name: 'Jumlah Anak' })
    server.online = false
    await user.type(kidsBoxes()[0]!, '15')
    expect(await screen.findByText(/^Belum tersimpan karena tidak tersambung/, {}, { timeout: 4000 })).toBeInTheDocument()
    server.online = true
    await server.openAs('pembina', path)
    await waitFor(() => expect(kidsBoxes()[0]).toHaveValue('15'))
    await waitFor(async () => expect((await stored())?.content.classes[0]!.kids).toBe(15), { timeout: 4000 })
  })

  it('LI-10 dan LI-12 koordinator mengisi lalu menandatangani, dan melihat jumlah persembahannya', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda tangani' }))
    const sheet = dialog('Tanda Tangan')
    await user.click(sheet.getByRole('button', { name: 'Tanda tangani' }))
    expect(sheet.getByText('Tulis tanda tangannya dulu.')).toBeInTheDocument()
    draw()
    await user.click(sheet.getByRole('button', { name: 'Tanda tangani' }))
    expect(await screen.findByText('Sudah ditandatangani')).toBeInTheDocument()
    expect(screen.getByText('Laporan sudah ditandatangani')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Tanda tangan Aurelia Mahesti' })).toBeInTheDocument()
    expect(await screen.findByText('Rp1.250.000')).toBeInTheDocument()
    expect(await stored()).toMatchObject({ status: 'ditandatangani', offering: 1250000, content: { companions: 4 } })
    const [saved] = await server.query<{ strokes: string }>("select signer ->> 'strokes' as strokes from public.service_reports")
    expect(saved!.strokes).toBe(STROKES)
  })

  it('LI-12 Penggerak tidak melihat lagi jumlah persembahan yang sudah tersimpan', async () => {
    await appoint('penggerak')
    const path = await pathOf()
    const user = await server.openAs('pembina', path)
    await screen.findByRole('region', { name: 'Jumlah Anak' })
    expect(screen.getByText('Setelah halaman ini ditutup, hanya terlihat koordinator, wakil koordinator, dan superadmin.')).toBeInTheDocument()
    await fill(user)
    await waitFor(async () => expect((await stored())?.offering).toBe(1250000), { timeout: 4000 })
    await server.openAs('pembina', path)
    expect(await screen.findByText('Sudah diisi. Jumlahnya hanya terlihat koordinator, wakil koordinator, dan superadmin.')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('1.250.000')
  })

  it('LI-9 koordinator mendapat menu superadmin, dan alasannya terlihat di Akun dan Peran', async () => {
    await appoint()
    await server.openAs('pembina', '/akun')
    await heading('Akun dan Peran')
    const all = await screen.findByRole('region', { name: 'Superadmin (2)' })
    expect(within(all).getAllByRole('link')).toHaveLength(2)
    const user = await server.openAs('superadmin', '/akun')
    await user.click(await screen.findByRole('link', { name: /Aurelia Mahesti/ }))
    expect(await screen.findByText('Kakak ini juga superadmin selama menjadi Koordinator Ibadah Reguler I. Jabatannya diatur di menu Koordinator Ibadah.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Kakak Pembina/ })).toBeChecked()
  })

  it('LI-1 Menara Doa tidak punya laporan', async () => {
    const [service] = await server.query<{ id: string }>("insert into public.services (name, service_date, start_time) values ('Menara Doa', '2026-12-27', '09:00') returning id")
    await server.openAs('superadmin', `/absen/${service!.id}`)
    await heading('Menara Doa')
    expect(screen.queryByRole('link', { name: 'Laporan Ibadah' })).toBeNull()
    await server.openAs('superadmin', `/absen/${await server.serviceId(FIRST)}`)
    expect(await screen.findByRole('link', { name: 'Laporan Ibadah' })).toBeInTheDocument()
    await server.openAs('superadmin', `/kegiatan/${service!.id}/laporan`)
    expect(await screen.findByText('Laporan ibadah ini tidak ada.')).toBeInTheDocument()
  })

  it('LI-2 yang melayani bisa diganti, dan nama di jadwalnya tetap terlihat', async () => {
    await appoint()
    await server.publishRoster('2026-12')
    const user = await server.openAs('pembina', await pathOf())
    const serving = within(await screen.findByRole('region', { name: 'Yang Melayani' }))
    const [task] = serving.getAllByRole('button', { name: /^WL 1/ })
    const planned = task!.textContent!.replace('WL 1', '')
    await user.click(task!)
    const sheet = dialog('WL 1')
    await user.click(sheet.getByRole('checkbox', { name: new RegExp(`^${planned}`) }))
    await user.type(sheet.getByLabelText('Nama di luar daftar pembina'), 'budi santosa')
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    expect(serving.getByRole('button', { name: /^WL 1/ })).toHaveTextContent(`WL 1Budi SantosaDi jadwal: ${planned}`)
    await waitFor(async () => expect((await stored())?.content.tasks.find((item) => item.name === 'WL 1')!.served).toEqual([{ id: null, name: 'Budi Santosa' }]), { timeout: 4000 })
  })

  it('kelas dan tugas yang tidak ada di jadwal bisa ditambah', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await user.click(await screen.findByRole('button', { name: 'Tambah kelas' }))
    await user.type(dialog('Tambah Kelas').getByLabelText('Nama kelas'), 'kelas kecil')
    await user.click(dialog('Tambah Kelas').getByRole('button', { name: 'Tambah kelas' }))
    expect(dialog('Tambah Kelas').getByText('Kelas ini sudah ada.')).toBeInTheDocument()
    await user.type(dialog('Tambah Kelas').getByLabelText('Nama kelas'), ' tambahan')
    await user.click(dialog('Tambah Kelas').getByRole('button', { name: 'Tambah kelas' }))
    expect(screen.getByLabelText('Jumlah anak Kelas Kecil Tambahan')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hapus Kelas Kecil Tambahan' }))
    expect(screen.queryByLabelText('Jumlah anak Kelas Kecil Tambahan')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Tambah tugas' }))
    await user.type(dialog('Tambah Tugas').getByLabelText('Nama tugas'), 'fotografer')
    await user.click(dialog('Tambah Tugas').getByRole('button', { name: 'Pilih kakak' }))
    await user.click(dialog('Fotografer').getByRole('checkbox', { name: 'Cornelia Praba' }))
    await user.click(dialog('Fotografer').getByRole('button', { name: 'Simpan' }))
    expect(screen.getByRole('button', { name: /^Fotografer/ })).toHaveTextContent('Cornelia Praba')
  })

  it('LI-8 laporan yang masih perlu penyesuaian kembali ke pengirimnya dengan catatan', async () => {
    await appoint('penggerak')
    const path = await pathOf()
    let user = await server.openAs('pembina', path)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Kirim ke koordinator' }))
    expect(await screen.findByText('Menunggu tanda tangan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ubah laporan lagi' })).toBeInTheDocument()

    user = await server.openAs('superadmin', path)
    expect(await screen.findByText('Rp1.250.000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Masih perlu penyesuaian' }))
    await user.click(dialog('Masih Perlu Penyesuaian').getByRole('button', { name: 'Kirim' }))
    expect(dialog('Masih Perlu Penyesuaian').getByText('Tulis dulu apa yang perlu disesuaikan.')).toBeInTheDocument()
    await user.type(dialog('Masih Perlu Penyesuaian').getByLabelText('Apa yang perlu disesuaikan?'), 'Pendamping kurang satu')
    await user.click(dialog('Masih Perlu Penyesuaian').getByRole('button', { name: 'Kirim' }))
    await waitFor(async () => expect((await stored())?.status).toBe('penyesuaian'))

    user = await server.openAs('pembina', path)
    expect(await screen.findByText('Yang perlu disesuaikan:')).toHaveTextContent('Pendamping kurang satu')
    expect(screen.getByText('Sudah diisi. Jumlahnya hanya terlihat koordinator, wakil koordinator, dan superadmin.')).toBeInTheDocument()
    // Jumlah persembahannya tidak perlu diketik ulang.
    await user.click(screen.getByRole('button', { name: 'Kirim ke koordinator' }))
    await waitFor(async () => expect(await stored()).toMatchObject({ status: 'menunggu', offering: 1250000 }))
  })

  it('LI-9 kakak yang bukan pengurusnya tidak melihat isinya sebelum ditandatangani', async () => {
    await server.openAs('pembina', await pathOf())
    expect(await screen.findByText('Isi laporan ini bisa dilihat setelah ditandatangani.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Unduh|Kirim|Tanda tangani/ })).toBeNull()
  })

  it('LI-14 laporan yang belum dilengkapi terlihat di Hari Ini dan Kegiatan', async () => {
    await appoint()
    let user = await server.openAs('pembina', '/')
    const alerts = within(await screen.findByRole('region', { name: 'Laporan yang Belum Selesai' }))
    expect(alerts.getAllByRole('link').map((link) => link.textContent)).toEqual(['Ibadah Reguler I, 27 DesBelum dilengkapi'])
    await user.click(alerts.getByRole('link'))
    await heading('Laporan Ibadah')

    user = await server.openAs('pembina', '/kegiatan')
    expect(await screen.findByRole('link', { name: 'Laporan belum dilengkapi, Ibadah Reguler I, 27 Desember 2026' })).toHaveAttribute('href', await pathOf())
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(within(screen.getByRole('group', { name: 'Laporan Ibadah' })).getByRole('button', { name: /^Belum dilengkapi/ }))
    await user.click(screen.getByRole('button', { name: /^Lihat 1 kegiatan/ }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Laporan / }).filter((link) => link.getAttribute('href')!.endsWith('/laporan') && link.getAttribute('href') !== '/laporan')).toHaveLength(1))
  })

  it('LI-13 dua lembar PDF, dan lembar Persembahan Kasih hanya untuk superadmin', async () => {
    await appoint('penggerak')
    const path = await pathOf()
    let user = await server.openAs('pembina', path)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda tangani' }))
    draw()
    await user.click(dialog('Tanda Tangan').getByRole('button', { name: 'Tanda tangani' }))
    await user.click(await screen.findByRole('button', { name: 'Unduh' }))
    expect(dialog('Unduh Laporan').queryByRole('button', { name: 'Persembahan Kasih' })).toBeNull()

    user = await server.openAs('superadmin', path)
    await user.click(await screen.findByRole('button', { name: 'Unduh' }))
    await user.click(dialog('Unduh Laporan').getByRole('button', { name: 'Laporan Ibadah Anak' }))
    await waitFor(() => expect(made.saved).toHaveBeenLastCalledWith(expect.any(Blob), 'Laporan Ibadah Anak Ibadah Reguler I 2026-12-27.pdf'))
    await user.click(dialog('Unduh Laporan').getByRole('button', { name: 'Persembahan Kasih' }))
    await waitFor(() => expect(made.saved).toHaveBeenLastCalledWith(expect.any(Blob), 'Laporan Pengajuan Persembahan Kasih 2026-12-27.pdf'))
    expect(made.offering.mock.calls[0]![1]).toHaveLength(6)
  })

  it('LI-9 superadmin menunjuk pengurus setiap ibadah, dan jabatannya terlihat di profil', async () => {
    const user = await server.openAs('superadmin', '/koordinator')
    await user.click(await screen.findByRole('button', { name: `Atur ${FIRST}` }))
    const pick = async (post: string, name: string) => {
      await user.click(dialog(FIRST).getByRole('combobox', { name: post }))
      await user.click(dialog(post).getByRole('option', { name }))
      await user.click(dialog(post).getByRole('button', { name: 'Selesai' }))
    }
    await pick('Koordinator', 'Aurelia Mahesti')
    await user.click(dialog(FIRST).getByRole('combobox', { name: 'Penggerak' }))
    expect(dialog('Penggerak').queryByRole('option', { name: 'Aurelia Mahesti' })).toBeNull()
    await user.click(dialog('Penggerak').getByRole('option', { name: 'Cornelia Praba' }))
    await user.click(dialog('Penggerak').getByRole('button', { name: 'Selesai' }))
    await user.click(dialog(FIRST).getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Cornelia Praba belum punya akun, jadi belum bisa mengisi atau menandatangani.')).toBeInTheDocument()
    const [helper] = await server.query<{ id: string }>("select id from public.helpers where name = 'Aurelia Mahesti'")
    await server.openAs('superadmin', `/pembina/${helper!.id}`)
    expect(await screen.findByText('Koordinator Ibadah Reguler I')).toBeInTheDocument()
  })

  it('halaman penunjukan hanya untuk superadmin', async () => {
    await server.openAs('pembina', '/koordinator')
    expect(await heading(/^Halo/)).toBeInTheDocument()
  })

  it('LI-18 menu Laporan memakai hitungan manual, dan persembahan hanya terlihat superadmin', async () => {
    await appoint('penggerak')
    const user = await server.openAs('pembina', await pathOf())
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda tangani' }))
    draw()
    await user.click(dialog('Tanda Tangan').getByRole('button', { name: 'Tanda tangani' }))
    await screen.findByText('Sudah ditandatangani')

    await server.openAs('pembina', '/laporan')
    const details = await screen.findByRole('region', { name: 'Rincian Laporan Ibadah' })
    expect(details).toHaveTextContent('5 anak dihitung manual, 3 diabsen di aplikasi, 4 pendamping')
    expect(document.body.textContent).not.toMatch(/Rp|Total persembahan/)

    await server.openAs('superadmin', '/laporan')
    expect(await screen.findByRole('region', { name: 'Rincian Laporan Ibadah' })).toHaveTextContent('Persembahan Rp1.250.000')
    expect(within(screen.getByRole('region', { name: 'Laporan Ibadah' })).getByText('Total persembahan').nextElementSibling).toHaveTextContent('Rp1.250.000')
  })

  it('keluar dengan isian yang belum tersimpan ditanyakan dulu', async () => {
    await appoint()
    const user = await server.openAs('pembina', '/menu')
    await heading('Menu')
    localStorage.setItem(DRAFTS_KEY, JSON.stringify({ [await server.serviceId(FIRST)]: { version: 0, content: {}, offering: null } }))
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Keluar' }))
    await user.click(dialog('Laporan Belum Tersimpan').getByRole('button', { name: 'Keluar' }))
    await waitFor(() => expect(localStorage.getItem(DRAFTS_KEY)).toBeNull())
  })
})

describe.skipIf(branch.features.serviceReport)('Tanpa laporan ibadah', () => {
  it('Arcadia tidak punya tautan maupun permintaan datanya', async () => {
    await server.openAs('superadmin', '/kegiatan')
    await heading('Kegiatan')
    await server.openAs('superadmin', '/')
    await heading(/^Halo/)
    expect(server.calls.filter((call) => /report_alerts|service_report|report_post/.test(call))).toEqual([])
    expect(screen.queryByRole('link', { name: 'Koordinator Ibadah' })).toBeNull()
  })
})
