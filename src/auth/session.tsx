import { isAuthRetryableFetchError, type AuthError, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { branch } from '../config/current'
import { codeOf, toApp } from '../data/api'
import { CACHE_KEY, DRAFTS_KEY, ROLE_KEY } from '../data/cache-key'
import type { Profile, Role } from '../domain/account'
import { leavePush } from '../lib/push'
import type { ErrorCode } from '../text/id'

export type { Role }
export type SignInProblem = 'offline' | 'cancelled' | 'unknown'

export type Access =
  | { status: 'checking' | 'unreachable' | 'wrongBranch' | 'closed' }
  | { status: 'signedOut'; problem?: SignInProblem }
  /** Baru pertama kali masuk, belum mengisi data diri. */
  | { status: 'new'; googleName: string; email: string }
  | { status: 'waiting'; profile: Profile }
  /** Sudah disetujui, belum melihat halaman sambutan. */
  | { status: 'welcome'; role: Role; name: string }
  | { status: 'ready'; role: Role; name: string }

interface Session {
  access: Access
  /** Hanya untuk tampilan. Izin yang sebenarnya dijaga database. */
  role: Role | null
  /** Nama panggilan tanpa "Kak". */
  name: string
  client: SupabaseClient
  /** Membuka halaman Google. Kembalinya ditangani saat aplikasi dimuat lagi. */
  signIn: () => Promise<SignInProblem | null>
  signOut: () => Promise<void>
  sendProfile: (profile: Profile) => Promise<ErrorCode | null>
  finishWelcome: () => void
  /** Memeriksa ulang tanpa menutup layar yang sedang terbuka. false berarti tidak tersambung. */
  refresh: () => Promise<boolean>
  retry: () => void
}

// Peran terakhir diingat supaya aplikasi langsung terbuka, termasuk saat sinyal putus.
interface Remembered {
  userId: string
  role: Role
  name: string
}
function recall(): Remembered | null {
  try {
    const value = JSON.parse(localStorage.getItem(ROLE_KEY) ?? 'null') as Partial<Remembered> | null
    return value?.userId && value.name && (value.role === 'pembina' || value.role === 'superadmin') ? (value as Remembered) : null
  } catch {
    return null
  }
}
const remember = (value: Remembered) => localStorage.setItem(ROLE_KEY, JSON.stringify(value))
// Data anak di HP ikut dihapus saat keluar.
function forget() {
  localStorage.removeItem(ROLE_KEY)
  localStorage.removeItem(CACHE_KEY)
  localStorage.removeItem(DRAFTS_KEY)
}

/** Aplikasi Arcadia menolak database MDL, dan sebaliknya. */
async function checkBranch(client: SupabaseClient): Promise<'ok' | 'wrong' | 'failed'> {
  const { data, error } = await client.rpc('app_branch')
  if (error) return 'failed'
  return data === branch.id ? 'ok' : 'wrong'
}

type MyAccount = Profile & { status: 'menunggu' | 'aktif' | 'nonaktif'; role: Role; welcomed: boolean }
async function fetchAccount(client: SupabaseClient): Promise<{ account: MyAccount | null } | 'failed'> {
  const { data, error } = await client.rpc('my_account')
  return error ? 'failed' : { account: toApp(data) as MyAccount | null }
}

const signOutHere = (client: SupabaseClient) => client.auth.signOut({ scope: 'local' })

const ready = ({ role, name }: Remembered): Access => ({ status: 'ready', role, name })
const offline = (known: Remembered | null): Access => (known ? ready(known) : { status: 'unreachable' })

function problemOf(error: AuthError): SignInProblem {
  if (isAuthRetryableFetchError(error)) return 'offline'
  const details = 'details' in error ? (error.details as { error?: string; code?: string } | null) : null
  return details?.error === 'access_denied' && details.code !== 'signup_disabled' ? 'cancelled' : 'unknown'
}

async function verify(client: SupabaseClient): Promise<{ access: Access; known?: Remembered }> {
  const { error: returned } = await client.auth.initialize()
  const { data, error } = await client.auth.getSession()
  const known = recall()
  if (!data.session) {
    if (error && isAuthRetryableFetchError(error)) return { access: offline(known) }
    return { access: returned ? { status: 'signedOut', problem: problemOf(returned) } : { status: 'signedOut' } }
  }
  const { id: userId, email = '', user_metadata: google } = data.session.user
  const [place, answer] = await Promise.all([checkBranch(client), fetchAccount(client)])
  if (place === 'wrong') return { access: { status: 'wrongBranch' } }
  if (place === 'failed' || answer === 'failed') return { access: offline(known?.userId === userId ? known : null) }

  const { account } = answer
  if (!account) return { access: { status: 'new', googleName: String(google.full_name ?? google.name ?? ''), email } }
  const { status, role, welcomed, ...profile } = account
  if (status === 'nonaktif') return { access: { status: 'closed' } }
  if (status === 'menunggu') return { access: { status: 'waiting', profile } }
  if (!welcomed) return { access: { status: 'welcome', role, name: profile.nickname } }
  const now = { userId, role, name: profile.nickname }
  return { access: ready(now), known: now }
}

const SessionContext = createContext<Session | null>(null)
const leave = (url: string) => window.location.assign(url)

export function SessionProvider({
  client,
  openPage = leave,
  children,
}: {
  client: SupabaseClient
  openPage?: (url: string) => void
  children: ReactNode
}) {
  const [access, setAccess] = useState<Access>(() => {
    const known = recall()
    return known ? ready(known) : { status: 'checking' }
  })
  const [attempt, setAttempt] = useState(0)
  // Bertambah setiap keluar, supaya pemeriksaan yang masih berjalan tidak membuka aplikasi lagi.
  const exits = useRef(0)

  const apply = useCallback(({ access: next, known }: Awaited<ReturnType<typeof verify>>) => {
    if (known) remember(known)
    else if (next.status !== 'ready' && next.status !== 'unreachable' && next.status !== 'wrongBranch') forget()
    setAccess(next)
  }, [])

  useEffect(() => {
    let current = true
    void verify(client).then((result) => {
      if (current) apply(result)
    })
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return
      current = false
      exits.current += 1
      forget()
      setAccess((now) => (now.status === 'signedOut' ? now : { status: 'signedOut' }))
    })
    return () => {
      current = false
      data.subscription.unsubscribe()
    }
  }, [client, attempt, apply])

  const signIn = useCallback(async (): Promise<SignInProblem | null> => {
    const place = await checkBranch(client)
    if (place === 'failed') return 'offline'
    if (place === 'wrong') {
      setAccess({ status: 'wrongBranch' })
      return null
    }
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // Kembali ke halaman yang tadinya dibuka, misalnya tautan persetujuan akun dari WhatsApp.
        redirectTo: window.location.origin + window.location.pathname,
        // HP yang dipakai bergantian harus selalu bisa memilih akun.
        queryParams: { prompt: 'select_account' },
        skipBrowserRedirect: true,
      },
    })
    if (error || !data.url) return 'unknown'
    openPage(data.url)
    return null
  }, [client, openPage])

  const signOut = useCallback(async () => {
    await leavePush(client)
    await signOutHere(client)
    forget()
    setAccess({ status: 'signedOut' })
  }, [client])

  const refresh = useCallback(async () => {
    const before = exits.current
    const result = await verify(client)
    if (exits.current !== before) return true
    if (result.access.status === 'unreachable') return false
    apply(result)
    return true
  }, [client, apply])

  const sendProfile = useCallback(
    async ({ fullName, nickname, birthDate, address }: Profile): Promise<ErrorCode | null> => {
      const { error, status } = await client.rpc('register_account', {
        p_full_name: fullName,
        p_nickname: nickname,
        p_birth_date: birthDate,
        p_address: address,
      })
      if (error) return codeOf(error as PostgrestError, status)
      return (await refresh()) ? null : 'offline'
    },
    [client, refresh],
  )

  const finishWelcome = useCallback(() => {
    if (access.status !== 'welcome') return
    // Kalau ini gagal terkirim, akibatnya hanya halaman sambutannya muncul sekali lagi.
    void client.rpc('finish_welcome').then(({ error }) => {
      if (!error) void refresh()
    })
    setAccess({ ...access, status: 'ready' })
  }, [client, access, refresh])

  const retry = useCallback(() => {
    setAccess({ status: 'checking' })
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo<Session>(
    () => ({
      access,
      role: access.status === 'ready' ? access.role : null,
      name: access.status === 'ready' ? access.name : '',
      client, signIn, signOut, sendProfile, finishWelcome, refresh, retry,
    }),
    [access, client, signIn, signOut, sendProfile, finishWelcome, refresh, retry],
  )
  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession() {
  const session = use(SessionContext)
  if (!session) throw new Error('useSession dipakai di luar SessionProvider')
  return session
}
