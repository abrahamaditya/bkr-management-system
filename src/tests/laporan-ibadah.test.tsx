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

/** Pindah ke satu langkah lewat urutan di atas isiannya. */
const STEPS = 'Langkah mengisi laporan'
async function step(user: User, title: string) {
  await user.click(within(await screen.findByRole('navigation', { name: STEPS })).getByRole('button', { name: new RegExp(`^${title}`) }))
  return within(screen.getByRole('region', { name: title }))
}
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Lanjut' }))
async function pickCounter(user: User, name = 'Bramantyo Wijana') {
  await user.click(screen.getByRole('button', { name: 'Dihitung Oleh: Pilih Kakak' }))
  await user.click(dialog('Hitung Persembahan').getByRole('checkbox', { name }))
  await user.click(dialog('Hitung Persembahan').getByRole('button', { name: 'Simpan' }))
}
async function fill(user: User) {
  await screen.findByRole('region', { name: 'Jumlah Anak' })
  for (const [i, box] of kidsBoxes().entries()) await user.type(box, String(i + 2))
  await user.type(screen.getByLabelText('Jumlah Pendamping'), '4')
  await next(user)
  await next(user)
  await next(user)
  await user.type(screen.getByLabelText('Jumlah Persembahan'), '1250000')
  await pickCounter(user)
  await next(user)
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
  it('LI-6 yang wajib dan masih kosong terlihat di tempatnya, dan laporannya belum bisa dikirim', async () => {
    await appoint('wakil')
    const user = await server.openAs('pembina', await pathOf())
    const review = await step(user, 'Periksa dan Kirim')
    const empties = () => review.getAllByText('Belum diisi').map((item) => item.previousElementSibling!.textContent)
    expect(empties()).toEqual(['Kelas Kecil', 'Kelas Besar', 'Total Anak', 'Jumlah Pendamping', 'Jumlah Persembahan', 'Dihitung Oleh'])
    // Belum ada yang dihitung, jadi belum disebut kurang dari absen.
    expect(review.getByText('Di aplikasi 3 anak')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Kirim|^Tanda Tangani/ })).toBeNull()

    // Langsung ke isian yang kosong, lalu kembali memeriksa.
    await user.click(screen.getByRole('button', { name: 'Isi yang Kosong' }))
    expect(screen.getByRole('heading', { name: 'Jumlah Anak' })).toHaveFocus()
    expect(kidsBoxes()[0]).toBeInvalid()
    for (const box of kidsBoxes()) await user.type(box, '2')
    await user.type(screen.getByLabelText('Jumlah Pendamping'), '1')
    await user.click(screen.getByRole('button', { name: 'Selesai' }))
    const again = within(screen.getByRole('region', { name: 'Periksa dan Kirim' }))
    expect(again.getAllByText('Belum diisi').map((item) => item.previousElementSibling!.textContent)).toEqual(['Jumlah Persembahan', 'Dihitung Oleh'])
    expect((await stored())?.status).not.toBe('menunggu')
  })

  it('isiannya dibagi per langkah, dan laporan yang dibuka lagi melanjutkan dari yang kosong', async () => {
    await appoint('wakil')
    const path = await pathOf()
    const user = await server.openAs('pembina', path)
    await screen.findByRole('region', { name: 'Jumlah Anak' })
    // Hanya isian langkah ini yang tampil.
    expect(screen.queryByLabelText('Jumlah Persembahan')).toBeNull()
    for (const box of kidsBoxes()) await user.type(box, '3')
    await user.type(screen.getByLabelText('Jumlah Pendamping'), '2')
    await next(user)
    expect(screen.getByRole('heading', { name: 'Pengajaran dan Aktivitas' })).toHaveFocus()
    await user.type(screen.getByLabelText('Pengajaran Kelas Kecil'), 'Daud dan Goliat')
    await user.click(screen.getByRole('button', { name: 'Sebelumnya' }))
    expect(kidsBoxes()[0]).toHaveValue('3')
    expect(within(screen.getByRole('navigation', { name: STEPS })).getByRole('button', { name: 'Jumlah Anak, sudah diisi' })).toHaveAttribute('aria-current', 'step')
    await waitFor(async () => expect((await stored())?.content).toMatchObject({ companions: 2, classes: [{ lesson: 'Daud dan Goliat' }, {}] }), { timeout: 4000 })
    await server.openAs('pembina', path)
    expect(await screen.findByLabelText('Jumlah Persembahan')).toBeInTheDocument()
  })

  it('LI-7 isian tersimpan sendiri, dan selisihnya dengan absen di aplikasi disebut', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await screen.findByText('Di aplikasi 3 anak')
    await user.type(kidsBoxes()[0]!, '12')
    expect(screen.getByText('Di aplikasi 3 anak, hitungan manual lebih banyak 9')).toBeInTheDocument()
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
    expect(await screen.findByText(/^Tidak tersambung\. Isiannya aman/, {}, { timeout: 4000 })).toBeInTheDocument()
    server.online = true
    await server.openAs('pembina', path)
    await waitFor(() => expect(kidsBoxes()[0]).toHaveValue('15'))
    await waitFor(async () => expect((await stored())?.content.classes[0]!.kids).toBe(15), { timeout: 4000 })
  })

  it('LI-10 dan LI-12 koordinator mengisi lalu menandatangani, dan melihat jumlah persembahannya', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda Tangani' }))
    const sheet = dialog('Tanda Tangan')
    await user.click(sheet.getByRole('button', { name: 'Tanda Tangani' }))
    expect(sheet.getByText('Tulis tanda tangannya dulu.')).toBeInTheDocument()
    draw()
    await user.click(sheet.getByRole('button', { name: 'Tanda Tangani' }))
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
    await step(user, 'Persembahan')
    expect(screen.getByText('Setelah disimpan, hanya Super Admin yang bisa melihatnya.')).toBeInTheDocument()
    await step(user, 'Jumlah Anak')
    await fill(user)
    await waitFor(async () => expect((await stored())?.offering).toBe(1250000), { timeout: 4000 })
    await server.openAs('pembina', path)
    expect(await screen.findByText('Sudah diisi, hanya terlihat Super Admin.')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('1.250.000')
  })

  it('LI-9 koordinator mendapat menu Super Admin, dan alasannya terlihat di Akun dan Peran', async () => {
    await appoint()
    await server.openAs('pembina', '/akun')
    await heading('Akun dan Peran')
    const all = await screen.findByRole('region', { name: 'Super Admin (2)' })
    expect(within(all).getAllByRole('link')).toHaveLength(2)
    const user = await server.openAs('superadmin', '/akun')
    await user.click(await screen.findByRole('link', { name: /Aurelia Mahesti/ }))
    expect(await screen.findByText('Otomatis Super Admin selama menjadi Koordinator Ibadah Reguler I.')).toBeInTheDocument()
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
    const serving = await step(user, 'Yang Melayani')
    const [task] = serving.getAllByRole('button', { name: /^WL 1/ })
    const planned = task!.textContent!.replace('WL 1', '')
    await user.click(task!)
    const sheet = dialog('WL 1')
    await user.click(sheet.getByRole('checkbox', { name: new RegExp(`^${planned}`) }))
    await user.type(sheet.getByLabelText('Nama di Luar Daftar Pembina'), 'budi santosa')
    await user.click(sheet.getByRole('button', { name: 'Simpan' }))
    expect(serving.getByRole('button', { name: /^WL 1/ })).toHaveTextContent(`WL 1Budi SantosaDi jadwal: ${planned}`)
    await waitFor(async () => expect((await stored())?.content.tasks.find((item) => item.name === 'WL 1')!.served).toEqual([{ id: null, name: 'Budi Santosa' }]), { timeout: 4000 })
  })

  it('kelas dan tugas yang tidak ada di jadwal bisa ditambah', async () => {
    await appoint()
    const user = await server.openAs('pembina', await pathOf())
    await user.click(await screen.findByRole('button', { name: 'Atur Kelas' }))
    const classes = dialog('Atur Kelas')
    await user.type(classes.getByLabelText('Nama Kelas'), 'kelas kecil')
    await user.click(classes.getByRole('button', { name: 'Tambah Kelas' }))
    expect(classes.getByText('Kelas ini sudah ada.')).toBeInTheDocument()
    await user.type(classes.getByLabelText('Nama Kelas'), ' tambahan')
    await user.click(classes.getByRole('button', { name: 'Tambah Kelas' }))
    await user.click(classes.getByRole('button', { name: 'Selesai' }))
    await user.type(screen.getByLabelText('Jumlah anak Kelas Kecil Tambahan'), '6')
    // Kelas yang sudah ada isinya ditanyakan dulu.
    await user.click(screen.getByRole('button', { name: 'Atur Kelas' }))
    await user.click(dialog('Atur Kelas').getByRole('button', { name: 'Hapus Kelas Kecil Tambahan' }))
    const sure = within(dialog('Atur Kelas').getByText('Isian di kelas ini ikut terhapus.').parentElement!)
    await user.click(sure.getByRole('button', { name: 'Hapus Kelas Kecil Tambahan' }))
    await user.click(dialog('Atur Kelas').getByRole('button', { name: 'Selesai' }))
    expect(screen.queryByLabelText('Jumlah anak Kelas Kecil Tambahan')).toBeNull()
    await step(user, 'Yang Melayani')

    await user.click(screen.getByRole('button', { name: 'Tambah Tugas' }))
    await user.type(dialog('Tambah Tugas').getByLabelText('Nama Tugas'), 'fotografer')
    await user.click(dialog('Tambah Tugas').getByRole('button', { name: 'Pilih Kakak' }))
    await user.click(dialog('Fotografer').getByRole('checkbox', { name: 'Cornelia Praba' }))
    await user.click(dialog('Fotografer').getByRole('button', { name: 'Simpan' }))
    expect(screen.getByRole('button', { name: /^Fotografer/ })).toHaveTextContent('Cornelia Praba')
  })

  it('LI-8 laporan yang masih perlu penyesuaian kembali ke pengirimnya dengan catatan', async () => {
    await appoint('penggerak')
    const path = await pathOf()
    let user = await server.openAs('pembina', path)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Kirim Laporan' }))
    expect(await screen.findByText('Menunggu tanda tangan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ubah Laporan Lagi' })).toBeInTheDocument()

    user = await server.openAs('superadmin', path)
    expect(await screen.findByText('Rp1.250.000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Masih Perlu Penyesuaian' }))
    await user.click(dialog('Masih Perlu Penyesuaian').getByRole('button', { name: 'Kirim' }))
    expect(dialog('Masih Perlu Penyesuaian').getByText('Tulis dulu apa yang perlu disesuaikan.')).toBeInTheDocument()
    await user.type(dialog('Masih Perlu Penyesuaian').getByLabelText('Apa yang Perlu Disesuaikan?'), 'Pendamping kurang satu')
    await user.click(dialog('Masih Perlu Penyesuaian').getByRole('button', { name: 'Kirim' }))
    await waitFor(async () => expect((await stored())?.status).toBe('penyesuaian'))

    user = await server.openAs('pembina', path)
    expect((await screen.findAllByText('Masih perlu penyesuaian'))[0]!.parentElement).toHaveTextContent('Pendamping kurang satu')
    expect(screen.getByText('Sudah diisi, hanya terlihat Super Admin.')).toBeInTheDocument()
    // Jumlah persembahannya tidak perlu diketik ulang.
    await user.click(screen.getByRole('button', { name: 'Kirim Laporan' }))
    await waitFor(async () => expect(await stored()).toMatchObject({ status: 'menunggu', offering: 1250000 }))
  })

  it('LI-9 kakak yang bukan pengurusnya tidak melihat isinya sebelum ditandatangani', async () => {
    await server.openAs('pembina', await pathOf())
    expect(await screen.findByText('Isinya bisa dilihat setelah ditandatangani.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Unduh|Kirim|Tanda Tangani/ })).toBeNull()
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
    await user.click(screen.getByRole('button', { name: /^Lihat 1 Kegiatan/ }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Laporan / }).filter((link) => link.getAttribute('href')!.endsWith('/laporan'))).toHaveLength(1))
  })

  it('LI-13 dua lembar PDF, dan lembar Persembahan Kasih hanya untuk Super Admin', async () => {
    await appoint('penggerak')
    const path = await pathOf()
    let user = await server.openAs('pembina', path)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda Tangani Sendiri' }))
    draw()
    await user.click(dialog('Tanda Tangan').getByRole('button', { name: 'Tanda Tangani' }))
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

  it('LI-9 Super Admin menunjuk pengurus setiap ibadah dari Daftar Pembina, dan statusnya terlihat di daftar itu', async () => {
    // Ibadah yang belum punya pasukan tetap bisa diatur pengurusnya.
    await server.query("update public.roster_blocks set team = null where name = 'English Service III'")
    const user = await server.openAs('superadmin', '/pembina')
    const teams = within(await screen.findByRole('group', { name: 'Pasukan' }))
    expect(await teams.findByRole('button', { name: 'English Service III' })).toBeInTheDocument()
    expect(teams.getByRole('button', { name: 'Pasukan 6' })).toBeInTheDocument()
    expect(teams.queryByRole('button', { name: 'Ibadah Reguler VI' })).toBeNull()
    await user.click(teams.getByRole('button', { name: 'Pasukan 1' }))
    await user.click(await within(await screen.findByRole('region', { name: FIRST })).findByRole('button', { name: 'Atur Koordinator' }))
    const pick = async (post: string, name: string | RegExp) => {
      await user.click(dialog(FIRST).getByRole('combobox', { name: post }))
      await user.click(dialog(post).getByRole('option', { name }))
      await user.click(dialog(post).getByRole('button', { name: 'Selesai' }))
    }
    await pick('Koordinator', /^Aurelia Mahesti ?Kak Aurel$/)
    await user.click(dialog(FIRST).getByRole('combobox', { name: 'Penggerak' }))
    expect(dialog('Penggerak').queryByRole('option', { name: /^Aurelia Mahesti/ })).toBeNull()
    await user.click(dialog('Penggerak').getByRole('option', { name: 'Cornelia Praba' }))
    await user.click(dialog('Penggerak').getByRole('button', { name: 'Selesai' }))
    await user.click(dialog(FIRST).getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Belum punya akun: Cornelia Praba')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /^Aurelia Mahesti ?Kak Aurel ?Pembina ?Koordinator Pasukan 1/ })).toBeInTheDocument()
  })

  it('LI-9 laporan yang belum punya pengurus membuka penunjukannya di tempat itu juga', async () => {
    const user = await server.openAs('superadmin', await pathOf())
    await user.click(await screen.findByRole('button', { name: 'Tunjuk Koordinator' }))
    expect(dialog(FIRST).getByRole('combobox', { name: 'Koordinator' })).toBeInTheDocument()
  })

  it('LI-18 menu Laporan memakai hitungan manual, dan persembahan hanya terlihat Super Admin', async () => {
    await appoint('penggerak')
    const user = await server.openAs('pembina', await pathOf())
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Tanda Tangani Sendiri' }))
    draw()
    await user.click(dialog('Tanda Tangan').getByRole('button', { name: 'Tanda Tangani' }))
    await screen.findByText('Sudah ditandatangani')

    await server.openAs('pembina', '/rekap?bagian=laporan')
    const details = await screen.findByRole('region', { name: 'Rincian Laporan Ibadah' })
    expect(details).toHaveTextContent('5 anak (aplikasi 3), 4 pendamping')
    expect(document.body.textContent).not.toMatch(/Rp|Total persembahan/)

    await server.openAs('superadmin', '/rekap?bagian=laporan')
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
    await heading(/^Shalom/)
    expect(server.calls.filter((call) => /report_alerts|service_report|report_post/.test(call))).toEqual([])
  })
})
