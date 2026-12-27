import { cleanup, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { MENU } from '../config/menu'
import { CACHE_KEY, OUTBOX_KEY } from '../data/cache-key'
import { startServer } from '../test/app'
import { text } from '../text/id'

it('halaman yang galat tidak mengosongkan layar, dan memuat ulang membuang salinan data yang rusak', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const server = await startServer()
  await server.openAs('pembina', '/anak')
  await screen.findByText('Dominic Suryanto')
  await waitFor(() => expect(localStorage.getItem(CACHE_KEY)).toContain('Dominic Suryanto'), { timeout: 3000 })
  cleanup()
  localStorage.setItem(CACHE_KEY, localStorage.getItem(CACHE_KEY)!.replace('"name":"Dominic Suryanto"', '"name":null'))
  localStorage.setItem(OUTBOX_KEY, '[]')

  const user = await server.openAs('pembina', '/anak')
  expect(await screen.findByRole('heading', { name: text.crash.title })).toBeInTheDocument()
  await user.click(screen.getAllByRole('link', { name: text.nav.today })[0]!)
  expect(await screen.findByRole('heading', { name: 'Halo, Kak Aurel!' })).toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: MENU.kids.label }))
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  await user.click(await screen.findByRole('button', { name: text.crash.reload }))
  await waitFor(() => expect(reload).toHaveBeenCalled())
  expect(localStorage.getItem(CACHE_KEY)).toBeNull()
  expect(localStorage.getItem(OUTBOX_KEY)).toBe('[]')
})
