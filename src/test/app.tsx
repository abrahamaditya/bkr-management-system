// Menjalankan aplikasi di atas database contoh yang asli. Jamnya berhenti di Minggu, 27 Desember 2026 pukul 09.20.
import type { PGlite } from '@electric-sql/pglite'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect } from 'vitest'
import accounts from '../../supabase/local/accounts.json'
import { openLocalDatabase } from '../../supabase/local/database'
import { createGateway, sessionOf } from '../../supabase/local/gateway'
import { seedSampleData } from '../../supabase/local/seed'
import { App } from '../App'
import { SessionProvider, type Role } from '../auth/session'
import { branch } from '../config/current'
import { ROLE_KEY } from '../data/cache-key'
import { formatLongDate } from '../domain/time'
import { connect } from '../lib/supabase'
import { text } from '../text/id'

// jsdom belum mengenal showModal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}

type SampleAccount = keyof typeof accounts

const setClock = (db: PGlite, time: string) =>
  db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = ''
    as $$ select timestamptz '${time}' $$`)

let sample: Promise<PGlite> | undefined
async function openSample() {
  const db = await openLocalDatabase(branch.id)
  await seedSampleData(db, branch.id)
  await setClock(db, '2026-12-27 09:20+07')
  return db
}

let previous: { close: () => Promise<void> } | undefined
export async function startServer() {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  await previous?.close()
  const db = (await (await (sample ??= openSample())).clone()) as PGlite
  previous = db
  const gateway = createGateway(db)
  const server = {
    online: true,
    /** Isi setiap permintaan, untuk memeriksa apa yang benar-benar dikirim. */
    calls: [] as string[],
    /** Menahan jawaban untuk permintaan yang memuat teks ini, untuk meniru sinyal lambat. */
    hold: null as { match: string; until: Promise<void> } | null,
    /** Permintaannya sampai ke database, tetapi jawabannya hilang di jalan. */
    loseAnswer: null as string | null,
    setClock: (time: string) => setClock(db, `2026-12-27 ${time}+07`),
    /** JD-11: tanpa ini, jadwal bulan itu hanya terlihat superadmin. */
    publishRoster: (month: string) => db.query('insert into public.roster_publications (month, published_at) values ($1, private.clock()) on conflict do nothing', [`${month}-01`]),
    query: async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows,
    serviceId: async (name: string, date = '2026-12-27') =>
      (await db.query<{ id: string }>('select id from public.services where name = $1 and service_date = $2', [name, date])).rows[0]!.id,
  }
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const call = `${request.method} ${url.pathname}${url.search} ${await request.clone().text()}`.trim()
    server.calls.push(call)
    if (!server.online) throw new TypeError('Failed to fetch')
    if (server.hold && call.includes(server.hold.match))
      await Promise.race([
        server.hold.until,
        new Promise((_, reject) => request.signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))),
      ])
    const answer = await gateway(request)
    if (server.loseAnswer && call.includes(server.loseAnswer)) throw new TypeError('Failed to fetch')
    return answer
  }
  const newClient = () => connect('http://supabase.test', 'kunci-publik', fetcher)
  let googlePage: string | null = null

  function open(path = '/') {
    cleanup()
    render(
      <MemoryRouter initialEntries={[path]}>
        <SessionProvider client={newClient()} openPage={(url) => (googlePage = url)}>
          <App />
        </SessionProvider>
      </MemoryRouter>,
    )
  }
  const keepSession = (account: SampleAccount) => localStorage.setItem(`bkr-${branch.id}-sesi`, JSON.stringify(sessionOf(accounts[account])))
  /** Membuka layar sebagai petugas yang sudah masuk sebelumnya. */
  async function openAs(role: Role, path: string) {
    keepSession(role)
    localStorage.setItem(ROLE_KEY, JSON.stringify({ userId: accounts[role].id, role, name: accounts[role].nickname }))
    open(path)
    return userEvent.setup()
  }
  /** Membuka layar sebagai pemilik akun Google yang belum tentu punya akses. */
  function openSignedIn(account: SampleAccount, path = '/') {
    keepSession(account)
    open(path)
    return userEvent.setup()
  }
  /** Memilih akun di halaman Google, lalu kembali ke aplikasi. 'batal' berarti menutup halaman itu. */
  async function chooseGoogle(account: SampleAccount | 'batal', path = '/') {
    await waitFor(() => expect(googlePage).not.toBeNull())
    const page = new DOMParser().parseFromString(await (await gateway(new Request(googlePage!))).text(), 'text/html')
    const link = [...page.querySelectorAll('a')].find((item) => item.textContent!.includes(account === 'batal' ? 'Batal' : accounts[account].name))!
    googlePage = null
    window.history.replaceState(null, '', new URL(link.href).pathname + new URL(link.href).search)
    open(path)
  }
  const askedPage = () => googlePage
  return Object.assign(server, { open, openAs, openSignedIn, chooseGoogle, askedPage })
}
export type TestServer = Awaited<ReturnType<typeof startServer>>

export const sampleAccount = (account: SampleAccount) => accounts[account]
export const heading = (name: string | RegExp) => screen.findByRole('heading', { name })
/** Semua yang sedang dibacakan pembaca layar, seperti hasil absen dan banyaknya data. */
export const announced = () => screen.getAllByRole('status').map((item) => item.textContent).join('\n')

type User = ReturnType<typeof userEvent.setup>
const panel = (name: string) => within(screen.getByRole('dialog', { name }))
/** Memilih satu isi dropdown. */
export async function choose(user: User, name: string, option: string | RegExp) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(panel(name).getByRole('option', { name: option }))
}
/** Memilih tanggal di kalender, dengan berpindah bulan kalau perlu. */
export async function pickDate(user: User, label: string, date: string) {
  await user.click(screen.getByLabelText(label))
  const calendar = panel(label)
  for (;;) {
    const [month, year] = calendar.getByRole('button', { name: text.picker.pickMonth }).textContent!.split(' ') as [(typeof text.months)[number], string]
    const away = (Number(date.slice(0, 4)) - Number(year)) * 12 + Number(date.slice(5, 7)) - 1 - text.months.indexOf(month)
    if (away === 0) break
    await user.click(calendar.getByRole('button', { name: away > 0 ? text.picker.nextMonth : text.picker.previousMonth }))
  }
  await user.click(calendar.getByRole('button', { name: formatLongDate(date) }))
}
export async function pickTime(user: User, label: string, time: string) {
  const [hour, minute] = time.split(':')
  await user.click(screen.getByLabelText(label))
  await user.click(panel(label).getByRole('button', { name: `${text.picker.hour} ${hour}` }))
  await user.click(panel(label).getByRole('button', { name: `${text.picker.minute} ${minute}` }))
  await user.click(panel(label).getByRole('button', { name: text.picker.done }))
}
