import { hashKey, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { branch } from '../config/current'
import { tidyReport } from '../domain/service-report'
import { AppError, type ReportContent, type ServiceReportDetail } from './api'
import { DRAFTS_KEY } from './cache-key'
import { useData, useNow } from './provider'

// Berisi persembahan dan tanda tangan, jadi tidak ikut disimpan di HP.
export function useServiceReport(id: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['service-report', id], queryFn: () => api.serviceReport(id) })
}
export function useReportRows(scope: string, enabled = true) {
  const { api } = useData()
  return useQuery({ queryKey: ['service-report-rows', scope], queryFn: () => api.serviceReportRows(scope), enabled: branch.features.serviceReport && enabled })
}
export function useReportAlerts(enabled = true) {
  const { api } = useData()
  return useQuery({ queryKey: ['report-alerts'], queryFn: () => api.reportAlerts(), enabled: branch.features.serviceReport && enabled, refetchInterval: 5 * 60_000 })
}
export function useReportPosts() {
  const { api } = useData()
  return useQuery({ queryKey: ['report-posts'], queryFn: () => api.reportPosts(), enabled: branch.features.serviceReport })
}
/** LI-9: jabatan yang membuat akun seorang pembina ikut memegang hak superadmin. */
export function useLeads() {
  const posts = useReportPosts().data?.posts
  return useCallback((helperId: string | null) => posts?.filter((item) => item.helperId === helperId && item.post !== 'penggerak') ?? [], [posts])
}

/** Isian yang belum sampai ke database. Dihapus begitu tersimpan. */
interface Draft {
  version: number
  content: ReportContent
  offering: number | null
}
const readDrafts = (): Record<string, Draft> => {
  try {
    return (JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? '{}') as Record<string, Draft> | null) ?? {}
  } catch {
    return {}
  }
}
export const hasDrafts = () => Object.keys(readDrafts()).length > 0
function keepDraft(id: string, draft: Draft | null) {
  const { [id]: _, ...rest } = readDrafts()
  const next = draft ? { ...rest, [id]: draft } : rest
  if (Object.keys(next).length === 0) localStorage.removeItem(DRAFTS_KEY)
  else localStorage.setItem(DRAFTS_KEY, JSON.stringify(next))
}

export type SaveState = { type: 'idle' } | { type: 'saving' } | { type: 'saved'; at: Date } | { type: 'failed'; error: AppError } | { type: 'conflict'; by: string | null }
const PAUSE_MS = 1200
const RETRY_MS = 5000
const sameContent = (a: ReportContent, b: ReportContent) => hashKey([tidyReport(a)]) === hashKey([tidyReport(b)])

/** LI-7: isian laporan yang tersimpan sendiri, dan tidak hilang waktu sinyal putus atau aplikasinya tertutup. */
export function useReportDraft(report: ServiceReportDetail) {
  const { api } = useData()
  const now = useNow()
  const queries = useQueryClient()
  const id = report.service.id
  const [kept] = useState(() => readDrafts()[id])
  const [content, setContent] = useState(() => kept?.content ?? report.content!)
  /** null berarti belum diketik sejak halaman ini dibuka. */
  const [offering, setOffering] = useState<number | null>(() => kept?.offering ?? report.offering)
  const [offeringKept, setOfferingKept] = useState(report.offeringFilled)
  const [state, setState] = useState<SaveState>({ type: 'idle' })
  const version = useRef(kept?.version ?? report.version)
  const latest = useRef({ content, offering })
  const unsentOffering = useRef(kept?.offering ?? null)
  const dirty = useRef(kept !== undefined)
  const running = useRef<Promise<unknown> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  async function send(): Promise<void> {
    dirty.current = false
    const sent = latest.current
    const amount = unsentOffering.current
    setState({ type: 'saving' })
    try {
      version.current = await api.saveServiceReport(id, version.current, tidyReport(sent.content), amount)
    } catch (error) {
      dirty.current = true
      if (!(error instanceof AppError)) throw error
      if (error.code !== 'laporan_diubah') {
        setState({ type: 'failed', error })
        throw error
      }
      // Bisa jadi kiriman sebelumnya sebenarnya sampai, dan hanya jawabannya yang hilang di jalan.
      const fresh = await api.serviceReport(id).catch(() => null)
      const arrived = fresh?.version === version.current + 1 && fresh.content && sameContent(fresh.content, sent.content)
      if (!arrived) {
        setState({ type: 'conflict', by: fresh?.updatedBy ?? null })
        throw error
      }
      version.current = fresh.version
      dirty.current = latest.current !== sent
    }
    if (amount !== null) setOfferingKept(true)
    if (unsentOffering.current === amount) unsentOffering.current = null
    if (!dirty.current) keepDraft(id, null)
    setState({ type: 'saved', at: now })
    queries.setQueryData<ServiceReportDetail | null>(['service-report', id], (old) =>
      old && { ...old, content: sent.content, version: version.current, status: old.status === 'belum' ? 'draf' : old.status, offeringFilled: old.offeringFilled || amount !== null })
  }
  /** Mengirim semua yang belum tersimpan. Hasilnya versi yang terakhir. */
  async function flush(): Promise<number> {
    clearTimeout(timer.current)
    while (running.current || dirty.current) {
      if (running.current) await running.current.catch(() => {})
      else await (running.current = send().finally(() => (running.current = null)))
    }
    return version.current
  }
  const conflict = state.type === 'conflict'
  const flushQuietly = useEffectEvent(() => {
    if (!conflict) void flush().catch(() => {})
  })

  function change(next: Partial<ReportContent>, amount?: number | null) {
    latest.current = { content: { ...latest.current.content, ...next }, offering: amount === undefined ? latest.current.offering : amount }
    if (amount !== undefined) unsentOffering.current = amount
    dirty.current = true
    setContent(latest.current.content)
    setOffering(latest.current.offering)
    keepDraft(id, { version: version.current, content: latest.current.content, offering: unsentOffering.current })
    clearTimeout(timer.current)
    if (!conflict) timer.current = setTimeout(flushQuietly, PAUSE_MS)
  }

  // Isian yang tertinggal dari sebelumnya, layar yang disembunyikan, dan halaman yang ditinggalkan.
  useEffect(() => {
    flushQuietly()
    const hidden = () => document.visibilityState === 'hidden' && flushQuietly()
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('online', flushQuietly)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('online', flushQuietly)
      flushQuietly()
      for (const name of ['service-report-rows', 'report-alerts']) void queries.invalidateQueries({ queryKey: [name] })
    }
  }, [])
  useEffect(() => {
    if (state.type !== 'failed') return
    const retry = setTimeout(flushQuietly, RETRY_MS)
    return () => clearTimeout(retry)
  }, [state])

  /** Mengganti isian dengan yang tersimpan di database. */
  function load(fresh: ServiceReportDetail) {
    clearTimeout(timer.current)
    keepDraft(id, null)
    version.current = fresh.version
    latest.current = { content: fresh.content!, offering: fresh.offering }
    unsentOffering.current = null
    dirty.current = false
    setContent(fresh.content!)
    setOffering(fresh.offering)
    setOfferingKept(fresh.offeringFilled)
    setState({ type: 'idle' })
  }
  // Diubah dari HP lain selagi di sini tidak ada yang sedang diketik.
  useEffect(() => {
    if (report.version > version.current && !dirty.current && !running.current && report.content) load(report)
  }, [report])

  async function reload() {
    keepDraft(id, null)
    dirty.current = false
    const fresh = await queries.fetchQuery({ queryKey: ['service-report', id], queryFn: () => api.serviceReport(id), staleTime: 0 })
    if (fresh?.content) load(fresh)
  }
  return { content, offering, offeringKept, state, change, flush, reload }
}
