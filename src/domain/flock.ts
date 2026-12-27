import type { ShepherdChange } from '../data/api'
import { attendancePercent } from './report'

interface Numbers {
  present: number
  possible: number
  services: { name: string; time: string; attendance: number }[]
}

/** GB-4. Null berarti belum ada data untuk dihitung. */
export function flockSummary({ present, possible, services }: Numbers) {
  const attendance = services.reduce((sum, service) => sum + service.attendance, 0)
  return {
    attendance,
    /** Rata-rata berapa ibadah yang diikuti satu anak di hari ia hadir (AB-3). */
    perDay: present === 0 ? null : attendance / present,
    percent: attendancePercent(present, possible),
    favorite: services[0] ?? null,
  }
}

/** Satu angka di belakang koma, dengan koma seperti tulisan Indonesia. */
export const oneDecimal = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 1 })

export type ShepherdMove = Omit<ShepherdChange, 'kidId' | 'name'> & { kids: { id: string | null; name: string }[] }
/** GB-8: anak yang dibagi dalam satu kali simpan menjadi satu catatan. */
export function movesOf(changes: ShepherdChange[]): ShepherdMove[] {
  const moves = new Map<string, ShepherdMove>()
  for (const { kidId, name, ...change } of changes) {
    const key = JSON.stringify([change.at, change.by, change.from, change.to, change.cause])
    const move = moves.get(key)
    const kid = { id: kidId, name }
    if (move) move.kids.push(kid)
    else moves.set(key, { ...change, kids: [kid] })
  }
  return [...moves.values()]
}
