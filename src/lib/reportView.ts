// Susunan Rekap yang dipilih kakak: urutan, yang disembunyikan, dan bentuk grafiknya. Hanya berlaku di HP atau laptop ini.
import { useSyncExternalStore } from 'react'

export interface ReportView {
  order: string[]
  hidden: string[]
  /** Bentuk grafik setiap bagian. */
  shapes: Record<string, string>
}
const KEY = 'bkr-rekap'
const EMPTY: ReportView = { order: [], hidden: [], shapes: {} }
const listeners = new Set<() => void>()
let last: { raw: string | null; view: ReportView } | null = null
/** Dipakai kalau browser menolak menyimpan, misalnya di mode penyamaran. */
let unsaved: string | null = null

function stored() {
  try {
    return unsaved ?? localStorage.getItem(KEY)
  } catch {
    return unsaved
  }
}
const names = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
function parse(raw: string | null): ReportView {
  try {
    const saved = JSON.parse(raw ?? '{}') as Partial<Record<keyof ReportView, unknown>> | null
    const shapes = saved?.shapes && typeof saved.shapes === 'object' ? Object.entries(saved.shapes).filter((item): item is [string, string] => typeof item[1] === 'string') : []
    return { order: names(saved?.order), hidden: names(saved?.hidden), shapes: Object.fromEntries(shapes) }
  } catch {
    // Isi yang rusak dianggap belum pernah diatur.
    return EMPTY
  }
}
export function reportView(): ReportView {
  const raw = stored()
  if (!last || last.raw !== raw) last = { raw, view: parse(raw) }
  return last.view
}
export function saveReportView(change: Partial<ReportView>) {
  const raw = JSON.stringify({ ...reportView(), ...change })
  try {
    localStorage.setItem(KEY, raw)
    unsaved = null
  } catch {
    unsaved = raw
  }
  for (const listener of listeners) listener()
}
export const resetReportView = (ids: string[]) => {
  const { order, hidden, shapes } = reportView()
  const rest = (list: string[]) => list.filter((id) => !ids.includes(id))
  saveReportView({ order: rest(order), hidden: rest(hidden), shapes: Object.fromEntries(Object.entries(shapes).filter(([id]) => !ids.includes(id))) })
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useReportView = () => useSyncExternalStore(subscribe, reportView)

/** Yang sudah diatur mengikuti urutannya. Yang belum pernah diatur tetap setelah tetangganya yang semula. */
export function arranged<T extends { id: string }>(items: T[], order: string[]): T[] {
  const known = items.filter((item) => order.includes(item.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const result = [...known]
  items.forEach((item, i) => {
    if (order.includes(item.id)) return
    const before = items.slice(0, i).reverse().find((other) => result.includes(other))
    result.splice(before ? result.indexOf(before) + 1 : 0, 0, item)
  })
  return result
}
/** Menukar tempat satu bagian. Bagian yang sedang tidak ada datanya tetap diingat urutannya. */
export function moved(ids: string[], id: string, by: -1 | 1, order: string[]): string[] {
  const at = ids.indexOf(id)
  const next = [...ids]
  next.splice(at, 1)
  next.splice(at + by, 0, id)
  return [...next, ...order.filter((item) => !ids.includes(item))]
}
