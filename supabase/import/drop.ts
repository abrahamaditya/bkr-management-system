// PD-12: menghapus anak yang sudah diputuskan orang, sesudah semua langkah lain. Ekspor aslinya tidak berubah.
import { clean } from './convert.ts'
import type { OldData } from './read.ts'

/** Isi hapus-anak.json: ID dan nama anak yang diperiksa, setelah digabung (PD-9) dan dirapikan (PD-10). */
export type OldDrop = Record<string, string>
export interface Dropped {
  id: string
  name: string
  /** Sebab anaknya tetap dipindahkan. null kalau jadi dihapus. */
  kept: string | null
}

export function dropKids(old: OldData, drop: OldDrop): OldData {
  // Absen dari ketiga tempat, supaya anak yang pernah hadir tidak pernah ikut terhapus.
  const attended = new Set([
    ...Object.entries(old.kids).filter(([, kid]) => kid.attendance.length > 0).map(([id]) => id),
    ...Object.values(old.services).flatMap((service) => service.attendance.map((item) => item.kidId)),
    ...old.others.map((item) => item.kidId),
  ])
  const inBatch = new Set(old.batches?.flatMap((batch) => batch.kids.map((kid) => kid.id)))
  const kids = { ...old.kids }
  const dropped: Dropped[] = []
  for (const [id, name] of Object.entries(drop)) {
    const kid = old.kids[id]
    // Anaknya sudah dihapus atau digabung di aplikasi lama.
    if (!kid) continue
    const kept =
      clean(kid.name) !== name ? 'Namanya sudah berbeda dari yang diperiksa'
      : attended.has(id) ? 'Sudah pernah hadir'
      : kid.isPrinted === true || inBatch.has(id) ? 'Kartunya sudah dicetak'
      : Object.values(kid.points ?? {}).some((points) => points.totalPoints) ? 'Sudah punya poin'
      : null
    if (!kept) delete kids[id]
    dropped.push({ id, name: clean(kid.name), kept })
  }
  return { ...old, kids, dropped }
}
