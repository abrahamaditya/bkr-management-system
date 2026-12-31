// PD-9: menggabungkan anak yang tercatat dobel dan sudah diputuskan orang, sebelum datanya diubah menjadi isi tabel baru.
// Hasilnya sama dengan "Gabung Data Dobel" di aplikasi, ditambah isian yang disetujui per anak.
import type { OldBatch, OldData, OldKid } from './read.ts'

/** Satu anak di gabung-anak.json. fill menggantikan isian anak yang dipertahankan. */
export interface OldMerge {
  keep: string
  remove: string[]
  fill?: Partial<Pick<OldKid, 'name' | 'birthDate' | 'parents' | 'mobile' | 'address' | 'school'>>
}
export interface Merged {
  keep: string
  remove: string
  /** Nama di data yang digabung. */
  name: string
  moved: number
  /** Absen di kegiatan yang juga dihadiri dengan ID yang dipertahankan. Tetap dihitung satu. */
  duplicate: number
}

export function mergeKids(old: OldData, merges: OldMerge[]): OldData {
  const target = new Map<string, string>()
  const seen = new Set<string>()
  for (const { keep, remove } of merges)
    for (const id of [keep, ...remove]) {
      if (seen.has(id)) throw new Error(`Daftar gabungan: anak ${id} tertulis dua kali`)
      seen.add(id)
      if (id !== keep) target.set(id, keep)
    }

  const visits = new Map<string, Set<string>>()
  const visit = (kidId: string, serviceId: string) => old.services[serviceId] && visits.set(kidId, (visits.get(kidId) ?? new Set()).add(serviceId))
  for (const [id, kid] of Object.entries(old.kids)) for (const item of kid.attendance) visit(id, item.serviceId)
  for (const [id, service] of Object.entries(old.services)) for (const item of service.attendance) visit(item.kidId, id)
  const inBatch = new Set(old.batches?.flatMap((batch) => batch.kids.map((kid) => kid.id)))
  const hasCard = (id: string) => old.kids[id]!.isPrinted === true || inBatch.has(id)

  const kids = { ...old.kids }
  const merged: Merged[] = []
  for (const { keep, remove, fill } of merges) {
    const kept = old.kids[keep]
    if (!kept) throw new Error(`Daftar gabungan: anak ${keep} tidak ada di data`)
    // Yang sudah tidak ada berarti sudah dihapus atau digabung di aplikasi lama.
    const found = remove.filter((id) => old.kids[id])
    const have = new Set(visits.get(keep))
    for (const id of found) {
      const kid = old.kids[id]!
      if (hasCard(id) && !hasCard(keep)) throw new Error(`Daftar gabungan: kartu ${id} sudah dicetak, sedangkan ${keep} belum. Pertahankan ${id}.`)
      if (Object.values(kid.points ?? {}).some((points) => points.totalPoints)) throw new Error(`Daftar gabungan: anak ${id} punya poin, jadi tidak bisa digabung`)
      const own = [...(visits.get(id) ?? [])]
      const moved = own.filter((serviceId) => !have.has(serviceId))
      for (const serviceId of moved) have.add(serviceId)
      merged.push({ keep, remove: id, name: kid.name, moved: moved.length, duplicate: own.length - moved.length })
      delete kids[id]
    }
    kids[keep] = { ...kept, ...fill, attendance: [...kept.attendance, ...found.flatMap((id) => old.kids[id]!.attendance)] }
  }

  const now = (id: string) => target.get(id) ?? id
  return {
    ...old,
    kids,
    services: Object.fromEntries(Object.entries(old.services).map(([id, service]) => [id, { ...service, attendance: service.attendance.map((item) => ({ ...item, kidId: now(item.kidId) })) }])),
    others: old.others.map((item) => ({ ...item, kidId: now(item.kidId) })),
    batches: old.batches?.map((batch): OldBatch => ({ ...batch, kids: batch.kids.map((kid) => (target.has(kid.id) ? { ...kid, id: now(kid.id), was: kid.id } : kid)) })),
    merged,
  }
}
