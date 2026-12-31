import { byName } from './kid'
import { placesOf } from './rank'

export const POINT_STEP = 10

export const GEMAR_POINTS = {
  'Sangat Rajin': 360,
  Rajin: 300,
  Kadang: 150,
  Jarang: 100,
  'Tidak pernah': 0,
} as const

export type Gemar = keyof typeof GEMAR_POINTS
export const COUNTED_CATEGORIES = ['kehadiran', 'menaraDoa', 'hafalan', 'jiwaBaru', 'aktivitas'] as const
export type CountedCategory = (typeof COUNTED_CATEGORIES)[number]

export type Points = Record<CountedCategory, number> & {
  /** PO-8: null berarti belum dinilai, berbeda dari "Tidak pernah". */
  gemar: Gemar | null
}

/** PO-2 */
export const attendanceCategory = (serviceName: string): CountedCategory =>
  serviceName.includes('Menara Doa') ? 'menaraDoa' : 'kehadiran'

export const gemarPoints = (gemar: Gemar | null): number => (gemar === null ? 0 : GEMAR_POINTS[gemar])

export interface PointRow extends Points {
  /** PO-9 */
  total: number
}
export const NO_POINTS: PointRow = { kehadiran: 0, menaraDoa: 0, hafalan: 0, jiwaBaru: 0, aktivitas: 0, gemar: null, total: 0 }

export type PointChange = { category: CountedCategory; delta: number } | { gemar: Gemar | null }

/** Meniru hitungan database supaya angkanya langsung berubah saat disentuh. Yang tersimpan tetap hitungan database. */
export function applyChange(row: PointRow, change: PointChange): PointRow {
  const next = 'gemar' in change ? { ...row, gemar: change.gemar } : { ...row, [change.category]: Math.max(0, row[change.category] + change.delta) }
  return { ...next, total: COUNTED_CATEGORIES.reduce((sum, category) => sum + next[category], gemarPoints(next.gemar)) }
}

/** PO-11: poin sama berarti peringkat sama, dan peringkat berikutnya dilewati (1, 2, 2, 4). Anak tanpa poin belum diberi peringkat. */
export function rankKids<T extends { name: string; points: number }>(kids: T[]): { rank: number; kid: T }[] {
  const sorted = kids.filter((kid) => kid.points > 0).sort((a, b) => b.points - a.points || byName(a, b))
  const places = placesOf(sorted.map((kid) => kid.points))
  return sorted.map((kid, i) => ({ rank: places[i]!, kid }))
}
