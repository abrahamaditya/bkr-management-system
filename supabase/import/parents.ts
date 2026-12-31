// PD-11: membagi satu isian orang tua dari aplikasi lama menjadi Papi, Mami, dan Lainnya.
import { clean } from './convert.ts'
import type { OldData, OldKid } from './read.ts'

/** Isi orang-tua.json, per ID anak. from adalah isian yang diperiksa, setelah digabung (PD-9) dan dirapikan (PD-10). */
export type OldParents = Record<string, { from: string; papi?: string; mami?: string; lainnya?: string }>
export interface Parents {
  father_name: string | null
  mother_name: string | null
  guardian_name: string | null
}

const words = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).sort().join(' ')

export function splitParents(old: OldData, decided: OldParents): OldData {
  const kids = { ...old.kids }
  for (const [id, { from, papi, mami, lainnya }] of Object.entries(decided)) {
    const kid = old.kids[id]
    // Isian yang sudah diubah orang setelah diperiksa tetap di Lainnya.
    if (!kid || clean(kid.parents) !== from) continue
    // Yang boleh hilang hanya keterangan seperti "(Ibu)", karena sudah menjadi nama kolomnya.
    if (words([papi, mami, lainnya].filter(Boolean).join(' ')) !== words(from.replace(/\((ibu|ayah|papi|mami)\)/gi, ''))) throw new Error(`Daftar orang tua: ada nama anak ${id} yang hilang atau berubah`)
    kids[id] = { ...kid, split: { father_name: papi ?? null, mother_name: mami ?? null, guardian_name: lainnya ?? null } }
  }
  return { ...old, kids }
}

/** Nama yang belum diketahui papi atau mami masuk Lainnya. */
export const parentsOf = ({ split, parents }: OldKid): Parents => split ?? { father_name: null, mother_name: null, guardian_name: clean(parents) || null }
