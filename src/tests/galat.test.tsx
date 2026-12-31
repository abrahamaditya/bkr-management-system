import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, expect, it, vi } from 'vitest'
import { MENU } from '../config/menu'
import { CACHE_KEY, OUTBOX_KEY } from '../data/cache-key'
import { startServer } from '../test/app'
import { text } from '../text/id'

let server: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => {
  server = await startServer()
})

it('halaman yang galat tidak mengosongkan layar, dan memuat ulang membuang salinan data yang rusak', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await server.openAs('pembina', '/anak')
  await screen.findByText('Dominic Suryanto')
  await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).toContain('Dominic Suryanto'), { timeout: 3000 })
  cleanup()
  localStorage.setItem(CACHE_KEY, localStorage.getItem(CACHE_KEY)!.replace('"name":"Dominic Suryanto"', '"name":{}'))
  localStorage.setItem(OUTBOX_KEY, '[]')

  const user = await server.openAs('pembina', '/anak')
  expect(await screen.findByRole('heading', { name: text.crash.title })).toBeInTheDocument()
  const alert = screen.getByRole('alert')
  expect([...alert.querySelectorAll('img')].map((img) => img.src)).toEqual([expect.stringMatching(/quiff-sad\.webp$/), expect.stringMatching(/quiff-sad-look\.webp$/)])
  // Petugas tidak perlu tahu galat teknisnya.
  expect(alert).not.toHaveTextContent(/TypeError|Error|detail/i)
  expect(within(alert).queryByText(/belum terkirim/)).toBeNull()
  await user.click(screen.getAllByRole('link', { name: text.nav.today })[0]!)
  expect(await screen.findByRole('heading', { name: 'Shalom, Kak Aurel!' })).toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: MENU.kids.label }))
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  await user.click(await screen.findByRole('button', { name: text.crash.reload }))
  await waitFor(() => expect(reload).toHaveBeenCalled())
  expect(localStorage.getItem(CACHE_KEY)).toBeNull()
  expect(localStorage.getItem(OUTBOX_KEY)).toBe('[]')
})

it('data yang gagal diambil memakai gambar yang sama, dan bisa dicoba lagi', async () => {
  server.online = false
  const user = await server.openAs('pembina', '/anak')
  expect(await screen.findByRole('heading', { name: text.connection.unreachable.title }, { timeout: 8000 })).toBeInTheDocument()
  expect(screen.getByRole('main').querySelectorAll('img[src*="quiff-sad"]')).toHaveLength(2)
  server.online = true
  await user.click(screen.getByRole('button', { name: text.login.retry }))
  expect(await screen.findByText('Dominic Suryanto')).toBeInTheDocument()
})
