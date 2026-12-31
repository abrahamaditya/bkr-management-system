import {
  dehydrate, hydrate, QueryClient, QueryClientProvider, replaceEqualDeep, useMutation, useQuery, useQueryClient,
  type DehydratedState, type QueryKey, type UseQueryOptions,
} from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSession } from '../auth/session'
import { Notice, Opening } from '../components/Notice'
import { Button } from '../components/ui'
import { jakartaDate } from '../domain/time'
import { cutText, errorText, useCut } from '../lib/connection'
import { text } from '../text/id'
import { AppError, createApi, markVersion, versionOf, type Api, type KidSummary, type Service } from './api'
import { CACHE_KEY, canSave, OLD_CACHE_KEY } from './cache-key'
import { ClockContext, DataContext } from './contexts'

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: AppError
  }
}

const DAY = 86_400_000
const KEPT = new Set(['context', 'today', 'kids', 'services', 'attendance', 'roster', 'myRoster'])
/** Yang panjang hanya disimpan untuk periode atau tahun berjalan, karena penyimpanan HP dibatasi sekitar 5 MB. */
const CURRENT_ONLY = new Set(['kids', 'services'])

interface Saved {
  at: number
  state: DehydratedState
  /** Sidik jari setiap daftar, supaya daftar yang belum berubah tidak diunduh lagi saat aplikasi dibuka. */
  versions?: Record<string, string | undefined>
}
interface Context {
  now: string
  activePeriod: string | null
  pendingAccounts: number | null
  scopes: string[]
  receivedAt: number
}

function openCache() {
  const queries = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 20_000, gcTime: DAY, retry: 1 },
      // Tanpa ini, perubahan saat offline menunggu diam-diam tanpa memberi tahu petugas.
      mutations: { networkMode: 'always' },
    },
  })
  localStorage.removeItem(OLD_CACHE_KEY)
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Saved | null
    if (saved && Date.now() - saved.at < 14 * DAY) {
      hydrate(queries, saved.state)
      for (const query of queries.getQueryCache().getAll()) markVersion(query.state.data, saved.versions?.[query.queryHash])
      // Jam HP bisa pernah salah, jadi salinan ini selalu diambil ulang, seberapa baru pun tanggalnya.
      void queries.invalidateQueries()
    }
  } catch {
    localStorage.removeItem(CACHE_KEY)
  }
  return queries
}

function keepCache(queries: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let kept: unknown[] = []
  const save = () => {
    clearTimeout(timer)
    timer = undefined
    // Setelah keluar, tidak ada data anak yang boleh tersimpan lagi di HP.
    if (!canSave()) return
    const context = queries.getQueryData<Context>(['context'])
    const current = context && (context.activePeriod ?? jakartaDate(new Date(context.now)).slice(0, 4))
    const wanted = queries.getQueryCache().getAll().filter(({ state, queryKey: [name, scope] }) =>
      state.status === 'success' && KEPT.has(String(name)) && (!CURRENT_ONLY.has(String(name)) || scope === current))
    // Daftar absen diambil setiap 5 detik. Kalau semuanya masih sama, penyimpanannya tidak perlu ditulis ulang.
    const contents = wanted.map((query) => query.state.data)
    if (contents.length === kept.length && contents.every((data, i) => data === kept[i])) return
    kept = contents
    const versions = Object.fromEntries(wanted.map((query) => [query.queryHash, versionOf(query.state.data)]))
    const state = dehydrate(queries, { shouldDehydrateQuery: (query) => wanted.includes(query), shouldDehydrateMutation: () => false })
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), state, versions } satisfies Saved))
    } catch {
      kept = []
      localStorage.removeItem(CACHE_KEY)
    }
  }
  const stop = queries.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || !KEPT.has(String(event.query.queryKey[0]))) return
    timer ??= setTimeout(save, 800)
  })
  // HP sering menutup aplikasi begitu layarnya disembunyikan.
  const hidden = () => {
    if (timer && document.visibilityState === 'hidden') save()
  }
  document.addEventListener('visibilitychange', hidden)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', hidden)
    stop()
  }
}

export interface AppData {
  api: Api
  /** Periode (Arcadia) atau tahun (MDL) yang sedang dilihat. */
  scope: string
  setScope: (scope: string) => void
  scopes: string[]
  /** Periode aktif, atau tahun ini. */
  currentScope: string
  today: string
  /** Akun yang menunggu disetujui. Selalu 0 untuk selain superadmin. */
  pendingAccounts: number
  /** Waktu data terakhir diterima, untuk disebut selama tidak tersambung. */
  receivedAt: Date
}

function Connected({ api, children }: { api: Api; children: ReactNode }) {
  const { retry: recheckAccess } = useSession()
  const cut = useCut()
  const queries = useQueryClient()
  const context = useQuery({
    queryKey: ['context'],
    queryFn: async (): Promise<Context> => {
      const { scopes, ...rest } = await api.context()
      if (!scopes) {
        // Akses dicabut saat aplikasi terbuka: periksa ulang akunnya, yang berakhir di halaman masuk.
        recheckAccess()
        throw new AppError('tidak_punya_akses')
      }
      return { ...rest, scopes, receivedAt: Date.now() }
    },
    refetchOnMount: 'always',
    // Selama putus, permintaan ini juga yang memeriksa apakah sudah tersambung lagi.
    refetchInterval: (query) => (cut || query.state.status === 'error' ? 10_000 : 5 * 60_000),
  })
  // Halaman yang gagal selama putus mengambil datanya sendiri begitu tersambung lagi.
  const wasCut = useRef(false)
  useEffect(() => {
    if (!cut && wasCut.current) void queries.invalidateQueries()
    wasCut.current = cut !== null
  }, [cut, queries])
  const { refetch } = context
  useEffect(() => {
    const again = () => void refetch({ cancelRefetch: false })
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [refetch])
  const [chosen, setScope] = useState<string | null>(null)
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])

  const info = context.data
  // HI-4: jam server yang dipakai, jadi jam HP yang salah tidak berpengaruh.
  const offset = info ? new Date(info.now).getTime() - info.receivedAt : 0
  const now = useMemo(() => new Date(Math.max(tick, info?.receivedAt ?? 0) + offset), [tick, offset, info?.receivedAt])
  const today = jakartaDate(now)

  const value = useMemo<AppData | null>(() => {
    if (!info) return null
    const currentScope = info.activePeriod ?? today.slice(0, 4)
    const scopes = info.scopes.includes(currentScope) ? info.scopes : [currentScope, ...info.scopes]
    return {
      api,
      scope: chosen && scopes.includes(chosen) ? chosen : currentScope,
      setScope,
      scopes,
      currentScope,
      today,
      pendingAccounts: info.pendingAccounts ?? 0,
      receivedAt: new Date(info.receivedAt + offset),
    }
  }, [api, chosen, info, offset, today])

  if (!value) {
    if (context.isPending && context.fetchStatus !== 'paused' && !cut) return <Opening />
    const code = context.error?.code ?? 'offline'
    const { title, body } = code === 'offline' ? cutText(cut) : { title: text.crash.data, body: errorText(code) }
    return (
      <Notice title={title} body={body}>
        <Button onClick={() => void refetch()}>{text.login.retry}</Button>
      </Notice>
    )
  }
  return (
    <DataContext value={value}>
      <ClockContext value={now}>{children}</ClockContext>
    </DataContext>
  )
}

export function DataProvider({ client, children }: { client: SupabaseClient; children: ReactNode }) {
  const [queries] = useState(openCache)
  const api = useMemo(() => createApi(client), [client])
  useEffect(() => keepCache(queries), [queries])
  return (
    <QueryClientProvider client={queries}>
      <Connected api={api}>{children}</Connected>
    </QueryClientProvider>
  )
}

export function useData() {
  const data = use(DataContext)
  if (!data) throw new Error('useData dipakai di luar DataProvider')
  return data
}
export function useNow() {
  const now = use(ClockContext)
  if (!now) throw new Error('useNow dipakai di luar DataProvider')
  return now
}

/** Daftar yang sering diambil ulang. Isinya hanya diunduh kalau berubah, dan baris yang sama tidak digambar ulang. */
export function useChangedList<T>(queryKey: QueryKey, fetchList: (old: T | undefined) => Promise<T>, options?: Pick<UseQueryOptions<T, AppError>, 'refetchInterval'>) {
  const queries = useQueryClient()
  return useQuery<T, AppError>({
    ...options,
    queryKey,
    queryFn: () => fetchList(queries.getQueryData<T>(queryKey)),
    structuralSharing: (old, data) => markVersion(replaceEqualDeep(old, data), versionOf(data)),
  })
}
export function useKids(scope: string) {
  const { api } = useData()
  return useChangedList(['kids', scope], (old: KidSummary[] | undefined) => api.kids(scope, old))
}
const byId = (kids: KidSummary[] | undefined): ReadonlyMap<string, KidSummary> => new Map(kids?.map((kid) => [kid.id, kid]))
/** Data anak menurut ID-nya, untuk layar yang hanya memegang daftar hadir. */
export function useKidIndex() {
  const kids = useKids(useData().currentScope).data
  return useMemo(() => byId(kids), [kids])
}
export function useKid(id: string, scope: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['kid', id, scope], queryFn: () => api.kid(id, scope) })
}
export function useServices(scope: string) {
  const { api } = useData()
  return useChangedList(['services', scope], (old: Service[] | undefined) => api.services(scope, old))
}
const NONE: Service[] = []
/** Kegiatan yang akan datang di tahun depan, supaya akhir Desember tetap terlihat apa yang berikutnya. Hanya untuk tahun berjalan. */
export function useNextYear(scope: string) {
  const { currentScope, scopes } = useData()
  const next = String(Number(currentScope) + 1)
  const ahead = scope === currentScope && scopes.includes(next)
  const { data } = useServices(ahead ? next : scope)
  return ahead ? (data ?? NONE) : NONE
}
/** Tanggal ikut di kuncinya, jadi lewat tengah malam jadwalnya diambil ulang. */
export function useToday() {
  const { api, today } = useData()
  return useQuery({ queryKey: ['today', today], queryFn: () => api.today(), refetchInterval: 60_000 })
}

/**
 * Perubahan data. Setelah selesai, semua layar mengambil data terbaru.
 * `removed` menyebut ID yang dihapus, supaya langsung hilang dari daftar.
 */
export function useAction<Input, Result>(work: (api: Api, input: Input) => Promise<Result>, removed?: (input: Input) => string) {
  const { api } = useData()
  const queries = useQueryClient()
  return useMutation<Result, AppError, Input>({
    mutationFn: (input) => work(api, input),
    onSuccess: (_, input) => {
      if (!removed) return
      const id = removed(input)
      for (const name of ['kids', 'services', 'helpers'])
        queries.setQueriesData<{ id: string }[]>({ queryKey: [name] }, (list) => list?.filter((item) => item.id !== id))
    },
    // Daftar yang masih dimuat pertama kali bisa menjawab dengan isi sebelum perubahan ini. Permintaan itu dibatalkan, lalu diambil lagi.
    onSettled: () => void queries.cancelQueries({ predicate: ({ state }) => state.data === undefined }).then(() => queries.invalidateQueries()),
  })
}
