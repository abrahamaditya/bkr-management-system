// Absen yang belum sampai ke database. Disimpan di HP lebih dulu, jadi tidak hilang walaupun aplikasi tertutup.
// Isinya hanya ID, tanpa nama anak, supaya aman tetap ada setelah petugas keluar.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ErrorCode } from '../text/id'
import type { Method } from './api'
import { OUTBOX_KEY } from './cache-key'

export interface Unsent {
  serviceId: string
  kidId: string
  method: Method
  /** Jam server saat anak diabsen. */
  at: string
  /** AB-15: sengaja dicatat setelah absennya ditutup. */
  late?: true
  /** Pernah dikirim tetapi jawabannya tidak sampai, jadi mungkin sudah tersimpan di database. */
  tried?: boolean
  /** Ditolak database. Tetap disimpan sampai petugas membacanya. */
  refused?: ErrorCode
}

const NONE: Unsent[] = []
let raw: string | null = null
let parsed = NONE
const listeners = new Set<() => void>()

/** Selalu dibaca dari HP, karena aplikasi bisa terbuka di dua jendela. */
export function listUnsent(): Unsent[] {
  const saved = localStorage.getItem(OUTBOX_KEY)
  if (saved !== raw) {
    raw = saved
    try {
      parsed = saved ? (JSON.parse(saved) as Unsent[]) : NONE
    } catch {
      parsed = NONE
    }
  }
  return parsed
}

function save(list: Unsent[]) {
  if (list.length > 0) localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))
  else localStorage.removeItem(OUTBOX_KEY)
  for (const listener of listeners) listener()
}

type Key = Pick<Unsent, 'serviceId' | 'kidId'>
const same = (a: Key) => (b: Key) => a.serviceId === b.serviceId && a.kidId === b.kidId

export const findUnsent = (key: Key) => listUnsent().find(same(key))
export const removeUnsent = (key: Key) => save(listUnsent().filter((item) => !same(key)(item)))
export const markUnsent = (key: Key, mark: Pick<Unsent, 'tried' | 'refused'>) =>
  save(listUnsent().map((item) => (same(key)(item) ? { ...item, ...mark } : item)))
/** false kalau penyimpanan HP penuh. */
export function addUnsent(entry: Unsent) {
  try {
    save([...listUnsent().filter((item) => !same(entry)(item)), entry])
    return true
  } catch {
    return false
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
export const useUnsent = () => useSyncExternalStore(subscribe, listUnsent)

const LATE_MS = 2000
/** Absen biasanya terkirim dalam sekejap, jadi baru diumumkan kalau tertahan. */
export function useStuck() {
  const list = useUnsent()
  const waiting = list.filter((item) => !item.refused)
  const any = waiting.length > 0
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!any) return setLate(false)
    const timer = setTimeout(() => setLate(true), LATE_MS)
    return () => clearTimeout(timer)
  }, [any])
  return { waiting: late ? waiting : NONE, refused: list.filter((item) => item.refused) }
}
