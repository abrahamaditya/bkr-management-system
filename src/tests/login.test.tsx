import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { heading, startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const google = () => screen.findByRole('button', { name: 'Masuk dengan Google' })
const enter = async () => userEvent.click(await google())

describe('Masuk', () => {
  it('tanpa login, tidak ada layar lain yang terbuka', async () => {
    server.open('/anak')
    await google()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
  it('AK-8 hanya lewat Google, tanpa kolom kata sandi', async () => {
    server.open()
    await google()
    expect(document.querySelectorAll('input')).toHaveLength(0)
  })
  it.each([
    ['pembina', 'Kak Aurel', 'Kakak Pembina'],
    ['superadmin', 'Kak Galuh', 'Super Admin'],
  ] as const)('AK-1 %s kembali dari Google dengan nama dan perannya', async (account, name, role) => {
    const target = account === 'superadmin' ? '/rekap' : '/kegiatan'
    const title = account === 'superadmin' ? 'Rekap' : 'Kegiatan'
    server.open(target)
    await enter()
    await server.chooseGoogle(account, target)
    expect(await screen.findByRole('region', { name: 'Akun' })).toHaveTextContent(`${name}${role}`)
    expect(await heading(title)).toBeInTheDocument()
    expect(window.location.search).toBe('')
  })
  it('selalu menawarkan pilihan akun, dan yang kembali lewat alamat hanya kode sekali pakai', async () => {
    server.open()
    await enter()
    await screen.findByRole('button', { name: 'Membuka Google...' })
    await waitFor(() => expect(server.askedPage()).not.toBeNull())
    const asked = new URL(server.askedPage()!).searchParams
    expect(asked.get('provider')).toBe('google')
    expect(asked.get('prompt')).toBe('select_account')
    expect(asked.get('code_challenge')).toBeTruthy()
  })
  it('batal di halaman Google kembali ke halaman masuk dengan penjelasan', async () => {
    server.open()
    await enter()
    await server.chooseGoogle('batal')
    expect(await screen.findByText(/^Kakak belum masuk\./)).toBeInTheDocument()
    expect(await google()).toBeEnabled()
  })
  it('internet putus saat menekan tombol masuk', async () => {
    server.online = false
    server.open()
    await enter()
    expect(await screen.findByText(/Periksa internet, lalu coba lagi/)).toBeInTheDocument()
    expect(server.askedPage()).toBeNull()
  })
  it('internet putus saat kembali dari Google', async () => {
    server.open()
    await enter()
    const loading = server.chooseGoogle('pembina')
    server.online = false
    await loading
    expect(await screen.findByText(/Periksa internet, lalu coba lagi/)).toBeInTheDocument()
  })
  it('AK-2 menolak database cabang lain sebelum membuka Google', async () => {
    await server.query('update public.app_settings set branch = $1', [branch.id === 'mdl' ? 'arcadia' : 'mdl'])
    server.open()
    await enter()
    expect(await heading('Aplikasi salah sambung')).toBeInTheDocument()
    expect(server.askedPage()).toBeNull()
  })
})
