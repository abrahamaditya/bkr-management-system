/** Pola untuk menandai potongan yang dicari. Null kalau kolom carinya kosong. */
export function searchPattern(query: string): RegExp | null {
  const needle = query.trim()
  return needle ? new RegExp(`(${needle.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')})`, 'giu') : null
}

/** Teksnya dipotong di setiap bagian yang cocok. Yang cocok selalu di urutan ganjil. */
export const splitMatches = (value: string, pattern: RegExp) => value.split(pattern)
