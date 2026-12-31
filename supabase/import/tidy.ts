// PD-10: merapikan penulisan nama, orang tua, alamat, dan sekolah yang sudah diperiksa orang, sebelum datanya diubah menjadi isi tabel baru.
import { clean } from './convert.ts'
import type { OldData, OldKid } from './read.ts'

const LABELS = { name: 'Nama', parents: 'Orang tua', address: 'Alamat', school: 'Sekolah' } as const
export type TidyField = keyof typeof LABELS
/** Isi rapikan-anak.json, per ID anak. to null berarti isiannya dikosongkan, misalnya "-". */
export type OldTidy = Record<string, Partial<Record<TidyField, { from: string; to: string | null }>>>
export interface Tidied {
  id: string
  label: string
  from: string
  to: string | null
  /** false kalau isian di ekspor sudah berbeda dari yang diperiksa, jadi dibiarkan. */
  done: boolean
}

export function tidyKids(old: OldData, tidy: OldTidy): OldData {
  const kids = { ...old.kids }
  const tidied: Tidied[] = []
  for (const [id, fields] of Object.entries(tidy)) {
    const kid = old.kids[id]
    // Anaknya sudah dihapus atau digabung di aplikasi lama.
    if (!kid) continue
    const changed: Partial<OldKid> = {}
    for (const [field, { from, to }] of Object.entries(fields) as [TidyField, { from: string; to: string | null }][]) {
      if (field === 'name' && !to) throw new Error(`Daftar perapian: nama anak ${id} tidak boleh kosong`)
      const done = clean(kid[field]) === from
      if (done) changed[field] = to ?? ''
      tidied.push({ id, label: LABELS[field], from: done ? from : clean(kid[field]), to, done })
    }
    kids[id] = { ...kid, ...changed }
  }
  return { ...old, kids, tidied }
}
