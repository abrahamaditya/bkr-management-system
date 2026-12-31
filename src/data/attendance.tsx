import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { serviceStatus } from '../domain/attendance'
import { isKidId } from '../domain/kid'
import { useCut } from '../lib/connection'
import type { ErrorCode } from '../text/id'
import { AppError, type Api, type KidSummary, type Method, type PresentKid, type Service, type ServiceAttendance } from './api'
import { SenderContext } from './contexts'
import { addUnsent, findUnsent, listUnsent, markUnsent, removeUnsent, useUnsent, type Unsent } from './outbox'
import { useChangedList, useData, useKids, useNow } from './provider'

export type AttendResult =
  | { kind: 'recorded' | 'already'; kidId: string; name: string; at: Date }
  /** code berisi ID kalau bentuknya seperti ID anak. */
  | { kind: 'unknown'; code: string | null }
  | { kind: 'failed'; name: string | null; code: ErrorCode; cancelling?: boolean }

export interface ListedKid extends PresentKid {
  unsent?: boolean
}
type Answered = (entry: Unsent, result: AttendResult) => void

const REFUSED = {
  closed: 'absen_ditutup',
  locked: 'periode_terkunci',
  unknown_service: 'kegiatan_dihapus',
  unknown_kid: 'anak_tidak_ditemukan',
} as const
const RETRY_MS = 10_000

const codeOf = (error: unknown): ErrorCode => (error instanceof AppError ? error.code : 'unknown')
const keyOf = (serviceId: string) => ['attendance', serviceId]

function findKid(queries: QueryClient, kidId: string) {
  for (const [, kids] of queries.getQueriesData<KidSummary[]>({ queryKey: ['kids'] })) {
    const kid = kids?.find((item) => item.id === kidId)
    if (kid) return kid
  }
}

/** HI-4: jam server, dihitung dari jawaban terakhirnya. */
function serverTime(queries: QueryClient) {
  const info = queries.getQueryData<{ now: string; receivedAt: number }>(['context'])
  return Date.now() + (info ? Date.parse(info.now) - info.receivedAt : 0)
}

/** Mengirim absen satu per satu. Absen baru dihapus dari HP setelah database menjawab. */
function createSender(api: Api, queries: QueryClient) {
  const watchers = new Set<Answered>()
  let line: Promise<unknown> = Promise.resolve()
  let running: Promise<void> | null = null

  /** Kirim dan batal tidak boleh bersamaan, karena urutannya di database menentukan hasil akhirnya. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = line.then(work)
    line = turn.catch(() => {})
    return turn
  }
  const tell = (entry: Unsent, result: AttendResult) => {
    for (const watcher of watchers) watcher(entry, result)
  }
  const ask = (entry: Unsent) =>
    api.record(entry.serviceId, entry.kidId, entry.method, Math.max(0, Math.floor((serverTime(queries) - Date.parse(entry.at)) / 1000)), entry.late)

  async function change(serviceId: string, update: (present: PresentKid[]) => PresentKid[]) {
    // Jawaban lama yang masih di jalan tidak boleh menimpa perubahan ini.
    await queries.cancelQueries({ queryKey: keyOf(serviceId) })
    queries.setQueryData<ServiceAttendance | null>(keyOf(serviceId), (data) => {
      if (data) return { ...data, present: update(data.present) }
      // Layar dibuka tanpa internet. Absen yang sudah terkirim harus tetap terhitung sampai daftarnya datang.
      const service = data === undefined && savedService(queries, serviceId)
      return service ? { service, present: update([]) } : data
    })
  }
  async function keep(entry: Unsent, attendedAt: string) {
    const kid = findKid(queries, entry.kidId)
    if (kid)
      await change(entry.serviceId, (present) => [
        { kidId: kid.id, name: kid.name, birthDate: kid.birthDate, groupName: kid.groupName, attendedAt, method: entry.method },
        ...present.filter((item) => item.kidId !== kid.id),
      ])
    return kid?.name ?? entry.kidId
  }
  function refresh() {
    void queries.invalidateQueries({ queryKey: ['attendance'] })
    for (const name of ['today', 'services', 'kids', 'kid', 'elsewhere', 'report', 'points-report', 'follow-up']) void queries.invalidateQueries({ queryKey: [name], refetchType: 'none' })
  }

  async function send(entry: Unsent): Promise<'next' | 'later' | 'stop'> {
    // Dibatalkan selagi menunggu giliran.
    if (!findUnsent(entry)) return 'next'
    markUnsent(entry, { tried: true })
    const refuse = (code: ErrorCode) => {
      markUnsent(entry, { refused: code })
      tell(entry, { kind: 'failed', name: findKid(queries, entry.kidId)?.name ?? entry.kidId, code })
    }
    try {
      const answer = await ask(entry)
      if (!('attendedAt' in answer)) refuse(REFUSED[answer.result])
      else {
        const name = await keep(entry, answer.attendedAt)
        removeUnsent(entry)
        // Jam yang sama berarti absen ini sendiri, yang jawaban pertamanya tidak sampai.
        const mine = Math.abs(Date.parse(answer.attendedAt) - Date.parse(entry.at)) < 2000
        tell(entry, { kind: mine ? 'recorded' : answer.result, kidId: entry.kidId, name, at: new Date(answer.attendedAt) })
      }
      return 'next'
    } catch (error) {
      const code = codeOf(error)
      if (code === 'offline' || code === 'tidak_punya_akses') return 'stop'
      if (code === 'unknown') return 'later'
      refuse(code)
      return 'next'
    }
  }

  async function sendAll() {
    const later = new Set<string>()
    let sent = false
    for (;;) {
      const entry = listUnsent().find((item) => !item.refused && !later.has(item.serviceId + item.kidId))
      if (!entry || !navigator.onLine) break
      const outcome = await inTurn(() => send(entry))
      if (outcome === 'stop') break
      if (outcome === 'later') later.add(entry.serviceId + entry.kidId)
      else sent = true
    }
    if (sent) refresh()
  }

  return {
    flush: () => (running ??= sendAll().finally(() => { running = null })),
    /** Daftar di HP bisa tertinggal beberapa detik, jadi anak yang tampak sudah absen tetap ditanyakan. */
    confirm: (entry: Unsent) =>
      inTurn(async () => {
        const answer = await ask(entry)
        if (answer.result !== 'recorded') return
        tell(entry, { kind: 'recorded', kidId: entry.kidId, name: await keep(entry, answer.attendedAt), at: new Date(answer.attendedAt) })
        refresh()
      }).catch(() => {}),
    /** Anak yang belum ada di daftar HP, misalnya baru didaftarkan lewat HP lain. */
    recordDirectly: (entry: Unsent): Promise<AttendResult> =>
      inTurn(async () => {
        const answer = await ask(entry)
        if (answer.result === 'unknown_kid') return { kind: 'unknown', code: entry.kidId }
        if (!('attendedAt' in answer)) return { kind: 'failed', name: null, code: REFUSED[answer.result] }
        await Promise.all([
          queries.invalidateQueries({ queryKey: keyOf(entry.serviceId) }),
          queries.invalidateQueries({ queryKey: ['kids'] }),
        ])
        const name = findKid(queries, entry.kidId)?.name ?? entry.kidId
        return { kind: answer.result, kidId: entry.kidId, name, at: new Date(answer.attendedAt) }
      }),
    async cancel(serviceId: string, kidId: string) {
      const key = { serviceId, kidId }
      const waiting = findUnsent(key)
      if (waiting && !waiting.tried) return removeUnsent(key)
      await inTurn(async () => {
        await api.cancel(serviceId, kidId)
        await change(serviceId, (present) => present.filter((item) => item.kidId !== kidId))
        removeUnsent(key)
      })
      refresh()
    },
    watch(watcher: Answered) {
      watchers.add(watcher)
      return () => void watchers.delete(watcher)
    },
  }
}
export type Sender = ReturnType<typeof createSender>
export function useSender() {
  const sender = use(SenderContext)
  if (!sender) throw new Error('useSender dipakai di luar AttendanceProvider')
  return sender
}

/** Antrean dikirim dari layar mana pun, begitu ada sambungan. */
export function AttendanceProvider({ children }: { children: ReactNode }) {
  const { api } = useData()
  const queries = useQueryClient()
  const sender = useMemo(() => createSender(api, queries), [api, queries])
  const cut = useCut()
  useEffect(() => {
    if (!cut) void sender.flush()
  }, [cut, sender])
  useEffect(() => {
    const send = () => void sender.flush()
    const shown = () => {
      if (document.visibilityState === 'visible') send()
    }
    send()
    const timer = setInterval(send, RETRY_MS)
    window.addEventListener('online', send)
    document.addEventListener('visibilitychange', shown)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', send)
      document.removeEventListener('visibilitychange', shown)
    }
  }, [sender])
  return <SenderContext value={sender}>{children}</SenderContext>
}

/** Jadwal yang tersimpan di HP, untuk membuka layar absen tanpa internet. */
function savedService(queries: QueryClient, serviceId: string) {
  const lists = [
    ...queries.getQueriesData<{ services: Service[] }>({ queryKey: ['today'] }).map(([, data]) => data?.services),
    ...queries.getQueriesData<Service[]>({ queryKey: ['services'] }).map(([, data]) => data),
  ]
  return lists.flatMap((list) => list ?? []).find((service) => service.id === serviceId)
}

/** Daftar hadir dari database, ditambah absen yang masih menunggu di HP ini. */
export function useAttendance(serviceId: string) {
  const { api, currentScope } = useData()
  const kids = useKids(currentScope).data
  const now = useNow()
  const queries = useQueryClient()
  const unsent = useUnsent()
  const query = useChangedList<ServiceAttendance | null>(keyOf(serviceId), (old) => api.attendance(serviceId, old), {
    // Petugas lain mengabsen dari HP masing-masing, jadi daftarnya sering diambil ulang selama absen dibuka.
    refetchInterval: ({ state }) => (state.data && serviceStatus(state.data.service, now) === 'live' ? 5_000 : 60_000),
  })
  // Pengambilan ulang menghapus status kesalahannya. Layar yang terlanjur dibuka tanpa internet tetap memakai
  // jadwal di HP sampai datanya datang, supaya kameranya tidak tertutup.
  const [cutFor, setCutFor] = useState<string | null>(null)
  if ((query.fetchStatus === 'paused' || query.error?.code === 'offline') && cutFor !== serviceId) setCutFor(serviceId)
  const cut = cutFor === serviceId
  const data = useMemo(() => {
    const saved = query.data === undefined && cut ? savedService(queries, serviceId) : undefined
    const known = saved ? { service: saved, present: [] } : query.data
    if (!known) return known
    const waiting = unsent
      .filter((item) => item.serviceId === serviceId && !item.refused && !known.present.some((kid) => kid.kidId === item.kidId))
      .map((item): ListedKid => {
        const kid = kids?.find((known) => known.id === item.kidId)
        return {
          kidId: item.kidId,
          name: kid?.name ?? item.kidId,
          birthDate: kid?.birthDate ?? null,
          groupName: kid?.groupName ?? null,
          attendedAt: item.at,
          method: item.method,
          unsent: true,
        }
      })
    // AB-10
    const present: ListedKid[] = [...waiting, ...known.present].sort((a, b) => Date.parse(b.attendedAt) - Date.parse(a.attendedAt))
    return { service: known.service, present }
  }, [query.data, cut, unsent, kids, queries, serviceId])
  return { data, isPending: query.isPending, fetchStatus: query.fetchStatus, error: query.error, refetch: query.refetch }
}

type Elsewhere = Awaited<ReturnType<Api['attendedElsewhere']>>[number]
/** AB-12: anak yang hadir di kegiatan lain pada tanggal yang sama. */
export function useElsewhere(serviceId: string) {
  const { api } = useData()
  return useChangedList(['elsewhere', serviceId], (old: Elsewhere[] | undefined) => api.attendedElsewhere(serviceId, old), { refetchInterval: 60_000 })
}

/**
 * Mencatat dan membatalkan absen di satu kegiatan. Hasil `record` langsung ada dari daftar di HP.
 * late: absen susulan (AB-15).
 * `onAnswer` dipanggil saat database menjawab, termasuk kalau jawabannya berbeda.
 */
export function useRecorder(serviceId: string, onAnswer: (kidId: string, result: AttendResult) => void, late = false) {
  const sender = useSender()
  const queries = useQueryClient()
  const running = useRef(new Set<string>())
  const [busy, setBusy] = useState<ReadonlySet<string>>(running.current)
  const answered = useRef(onAnswer)
  answered.current = onAnswer
  useEffect(
    () => sender.watch((entry, result) => {
      if (entry.serviceId === serviceId) answered.current(entry.kidId, result)
    }),
    [sender, serviceId],
  )

  /** Permintaan kedua untuk anak yang sama diabaikan selama yang pertama belum dijawab. */
  async function once(kidId: string, work: () => Promise<AttendResult | null>): Promise<AttendResult | null> {
    if (running.current.has(kidId)) return null
    running.current.add(kidId)
    setBusy(new Set(running.current))
    try {
      return await work()
    } catch (error) {
      return { kind: 'failed', name: findKid(queries, kidId)?.name ?? null, code: codeOf(error) }
    } finally {
      running.current.delete(kidId)
      setBusy(new Set(running.current))
    }
  }

  async function record(kidId: string, method: Method): Promise<AttendResult | null> {
    if (running.current.has(kidId)) return null
    const kid = findKid(queries, kidId)
    if (!kid && !isKidId(kidId)) return { kind: 'unknown', code: null }
    const entry: Unsent = { serviceId, kidId, method, at: new Date(serverTime(queries)).toISOString(), ...(late && { late }) }

    const waiting = findUnsent(entry)
    if (kid && waiting && !waiting.refused) return { kind: 'already', kidId, name: kid.name, at: new Date(waiting.at) }
    const present = queries.getQueryData<ServiceAttendance | null>(keyOf(serviceId))?.present.find((item) => item.kidId === kidId)
    if (present) {
      void sender.confirm(entry)
      return { kind: 'already', kidId, name: present.name, at: new Date(present.attendedAt) }
    }
    if (!kid || !addUnsent(entry)) return once(kidId, () => sender.recordDirectly(entry))
    void sender.flush()
    return { kind: 'recorded', kidId, name: kid.name, at: new Date(entry.at) }
  }

  /** Hasil null berarti absennya sudah dibatalkan. */
  const cancel = (kidId: string) =>
    once(kidId, async () => {
      await sender.cancel(serviceId, kidId)
      return null
    })

  return { record, cancel, busy }
}
