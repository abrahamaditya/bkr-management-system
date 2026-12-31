import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, sampleAccount, startServer, type TestServer } from '../test/app'

const NEW = sampleAccount('baru')
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const next = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Lanjut' }))
const saved = async (id = NEW.id) =>
  (await server.query('select full_name, nickname, birth_date::text, address, role, status from public.profiles where user_id = $1', [id]))[0]
const approve = (id = NEW.id) => server.query("update public.profiles set status = 'aktif' where user_id = $1", [id])
const wake = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))

/** Menjawab semua pertanyaan, mulai dari halaman pembuka. */
async function fillAll(user = server.openSignedIn('baru')) {
  await user.click(await screen.findByRole('button', { name: 'Mulai' }))
  await heading('Siapa nama lengkap Kakak?')
  await next(user)
  await user.type(await screen.findByRole('textbox', { name: 'Anak-anak memanggil Kakak siapa?' }), 'Kak Nia')
  await next(user)
  await user.type(await screen.findByLabelText('Tanggal'), '17')
  await choose(user, 'Bulan', 'Agustus')
  await user.type(screen.getByLabelText('Tahun'), '1999')
  await next(user)
  await user.type(await screen.findByRole('textbox', { name: 'Kakak tinggal di mana?' }), 'Jl. Contoh No. 7, Tangerang')
  await next(user)
  await heading('Sudah benar semua?')
  return user
}

describe('Kakak yang baru pertama kali masuk', () => {
  it('AK-9 dari Google sampai masuk ke aplikasi', async () => {
    server.open()
    await userEvent.click(await screen.findByRole('button', { name: 'Masuk dengan Google' }))
    await server.chooseGoogle('baru')
    expect(await heading(`Selamat Datang di BKR ${branch.name}!`)).toBeInTheDocument()
    expect(screen.getByText(`Masuk sebagai ${NEW.email}`)).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).toBeNull()

    const user = await fillAll(userEvent.setup())
    const summary = [...document.querySelectorAll('dl > div')].map((row) => row.textContent)
    expect(summary).toEqual(['Nama LengkapNathania Pramesti', 'Nama PanggilanKak Nia', 'Tanggal Lahir17 Agustus 1999', 'AlamatJl. Contoh No. 7, Tangerang'])
    await user.click(screen.getByRole('button', { name: 'Kirim' }))
    expect(await heading('Terima Kasih, Kak Nia!')).toBeInTheDocument()
    expect(await saved()).toEqual({
      full_name: 'Nathania Pramesti', nickname: 'Nia', birth_date: '1999-08-17', address: 'Jl. Contoh No. 7, Tangerang', role: 'pembina', status: 'menunggu',
    })
    expect(screen.queryByRole('navigation')).toBeNull()
    // Yang tersimpan hanya urusan login. Belum ada data gereja di HP ini.
    expect(Object.keys(localStorage).filter((key) => !key.startsWith(`bkr-${branch.id}-sesi`))).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Periksa Sekarang' }))
    expect(await screen.findByText('Akun Kakak belum disetujui.')).toBeInTheDocument()

    await approve()
    await wake()
    expect(await heading('Selamat Datang, Kak Nia!')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Masuk ke Aplikasi' }))
    expect(await heading('Shalom, Kak Nia!')).toBeInTheDocument()
    await waitFor(async () => expect(await server.query('select welcomed_at is not null as done from public.profiles where user_id = $1', [NEW.id])).toEqual([{ done: true }]))
    server.open()
    expect(await heading('Shalom, Kak Nia!')).toBeInTheDocument()
  })

  it('nama dari Google sudah terisi, dan nama panggilan bisa dipilih dari sana', async () => {
    const user = server.openSignedIn('baru')
    await user.click(await screen.findByRole('button', { name: 'Mulai' }))
    const name = await screen.findByRole('textbox', { name: 'Siapa nama lengkap Kakak?' })
    expect(name).toHaveValue(NEW.name)
    expect(name).toHaveFocus()
    expect(screen.getByText(/^Diambil dari akun Google/)).toBeInTheDocument()
    await user.type(name, '{Enter}')
    const choices = await screen.findByRole('group', { name: 'Pilihan dari nama lengkap' })
    await user.click(within(choices).getByRole('button', { name: 'Nathania' }))
    expect(screen.getByRole('textbox')).toHaveValue('Nathania')
    expect(screen.getByText('Shalom, Kak Nathania!')).toBeInTheDocument()
  })

  it('tidak bisa lanjut selama isiannya kosong atau keliru', async () => {
    const user = server.openSignedIn('baru')
    await user.click(await screen.findByRole('button', { name: 'Mulai' }))
    await user.clear(await screen.findByRole('textbox'))
    await next(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Isi nama lengkap dulu.')
    await user.type(screen.getByRole('textbox'), 'Nathania')
    expect(screen.queryByRole('alert')).toBeNull()
    await next(user)
    await user.type(await screen.findByRole('textbox', { name: /memanggil/ }), 'Kak ')
    await next(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Isi nama panggilan dulu.')
    await user.type(screen.getByRole('textbox'), 'Nia')
    await next(user)
    await screen.findByLabelText('Tanggal')
    for (const [day, month, year, message] of [
      ['', '', '', /^Isi tanggal, bulan, dan tahun lahir/],
      ['31', 'Februari', '1999', /tidak ada di kalender/],
      ['1', 'Januari', '99', /Tahunnya empat angka/],
      ['1', 'Januari', '1899', /Periksa lagi tahun lahirnya/],
      ['1', 'Januari', '2999', /Periksa lagi tahun lahirnya/],
    ] as const) {
      for (const [name, value] of [['Tanggal', day], ['Tahun', year]] as const) {
        await user.clear(screen.getByLabelText(name))
        if (value) await user.type(screen.getByLabelText(name), value)
      }
      if (month) await choose(user, 'Bulan', month)
      await next(user)
      expect(screen.getByRole('alert')).toHaveTextContent(message)
    }
    expect(server.calls.some((call) => call.includes('register_account'))).toBe(false)
  })

  it('mengubah satu jawaban dari ringkasan langsung kembali ke ringkasan', async () => {
    const user = await fillAll()
    await user.click(screen.getByRole('button', { name: 'Ubah nama panggilan' }))
    const field = await screen.findByRole('textbox', { name: /memanggil/ })
    await user.clear(field)
    await user.type(field, 'Nath')
    await next(user)
    await heading('Sudah benar semua?')
    expect(screen.getByText('Kak Nath')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(await screen.findByRole('textbox', { name: /memanggil/ })).toHaveValue('Nath')
  })

  it('langkah yang belum sampai tidak bisa dibuka dari alamatnya', async () => {
    server.openSignedIn('baru', '/?langkah=5')
    expect(await heading('Anak-anak memanggil Kakak siapa?')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '2 dari 5')
  })

  it('gagal terkirim tidak menghilangkan isiannya', async () => {
    const user = await fillAll()
    server.online = false
    await user.click(screen.getByRole('button', { name: 'Kirim' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tidak bisa tersambung')
    server.online = true
    await user.click(screen.getByRole('button', { name: 'Kirim' }))
    expect(await heading('Terima Kasih, Kak Nia!')).toBeInTheDocument()
  })

  it('salah pilih akun Google bisa diganti', async () => {
    const user = server.openSignedIn('baru')
    await user.click(await screen.findByRole('button', { name: 'Ganti Akun' }))
    expect(await screen.findByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
    expect(localStorage).toHaveLength(0)
  })
})

describe('Menunggu disetujui', () => {
  const PENDING = sampleAccount('menunggu')
  it('AK-9 membuka alamat mana pun tetap menampilkan halaman tunggu, tanpa data anak', async () => {
    server.openSignedIn('menunggu', '/anak')
    await heading('Terima Kasih, Kak Jess!')
    expect(within(screen.getByRole('list', { name: 'Tahap pendaftaran' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Data diri terkirim', 'Menunggu disetujui Super Admin', 'Masuk ke aplikasi',
    ])
    expect(server.calls.some((call) => /changed_list|today_overview|app_context/.test(call))).toBe(false)
  })
  it('pesan WhatsApp untuk Super Admin memuat nama dan tautan persetujuan', async () => {
    server.openSignedIn('menunggu')
    const link = await screen.findByRole('link', { name: 'Kabari Lewat WhatsApp' })
    const message = new URL(link.getAttribute('href')!).searchParams.get('text')
    expect(message).toContain(`saya ${PENDING.name}.`)
    expect(message).toContain('/akun')
  })
  it('data diri bisa diperbaiki', async () => {
    const user = server.openSignedIn('menunggu')
    await user.click(await screen.findByRole('button', { name: 'Ubah Data Diri' }))
    await user.click(await screen.findByRole('button', { name: 'Ubah alamat' }))
    const address = await screen.findByRole('textbox')
    await user.clear(address)
    await user.type(address, 'Jl. Baru No. 2')
    await next(user)
    await user.click(await screen.findByRole('button', { name: 'Kirim' }))
    await heading('Terima Kasih, Kak Jess!')
    expect(await saved(PENDING.id)).toMatchObject({ address: 'Jl. Baru No. 2', status: 'menunggu' })
  })
  it('keluar saat pemeriksaan sedang berjalan tidak membuka halaman tunggu lagi', async () => {
    const user = server.openSignedIn('menunggu')
    await screen.findByRole('button', { name: 'Periksa Sekarang' })
    let release = () => {}
    server.hold = { match: 'my_account', until: new Promise((resolve) => (release = resolve)) }
    await user.click(screen.getByRole('button', { name: 'Periksa Sekarang' }))
    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    await screen.findByRole('button', { name: 'Masuk dengan Google' })
    release()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(screen.getByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
  })
  it('pendaftaran yang ditolak menampilkan akun tidak aktif', async () => {
    await server.query("update public.profiles set status = 'nonaktif' where user_id = $1", [PENDING.id])
    const user = server.openSignedIn('menunggu')
    expect(await heading('Akun ini tidak aktif')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keluar' }))
    expect(await screen.findByRole('button', { name: 'Masuk dengan Google' })).toBeInTheDocument()
  })
})
