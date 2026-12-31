/** AN-14, dihitung database. */
export type Completeness = 'lengkap' | 'cukup' | 'kurang'

/** AN-2 */
export const GROUPS = ['Champion', 'Joyful', 'Love', 'Warrior'] as const

/** AN-7 */
export const isKidId = (value: string) => /^[A-Z]{4}-\d{4}$/.test(value)

/** AB-7: isi QR hanya ID. Aplikasi lama tidak membedakan huruf besar dan kecil. */
export const kidIdFromQr = (value: string) => value.trim().toUpperCase()

/** AN-10 */
export function matchesSearch(kid: { id: string; name: string }, query: string) {
  const needle = query.trim().toLowerCase()
  return kid.name.toLowerCase().includes(needle) || kid.id.toLowerCase().includes(needle)
}

const names = new Intl.Collator('id')
export const byName = (a: { name: string }, b: { name: string }) => names.compare(a.name, b.name)

export const CARD_FILTERS = ['belum-dicetak', 'belum-diambil', 'sudah-diambil'] as const
export type CardFilter = (typeof CARD_FILTERS)[number]
export const NO_GROUP = 'tanpa-grup'

/** KR-1 */
export const cardStatus = (kid: { cardPrinted: boolean; cardDelivered: boolean }): CardFilter =>
  kid.cardDelivered ? 'sudah-diambil' : kid.cardPrinted ? 'belum-diambil' : 'belum-dicetak'

/** AB-13. Anak yang sekali datang tidak ditanyai lagi (AN-18). */
export const lacksData = (kid: { completeness: Completeness; oneTime: boolean }) => kid.completeness === 'kurang' && !kid.oneTime

const words = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[^\p{L}\s]/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]!
}

/** AN-8: nama yang sama, salah ketik satu dua huruf, urutan katanya terbalik, atau hanya sebagian yang ditulis. */
export function similarKids<T extends { id: string; name: string }>(name: string, kids: T[], exceptId?: string): T[] {
  const mine = words(name)
  const joined = mine.join(' ')
  if (joined.length < 3) return []
  const allowed = joined.length < 8 ? 1 : 2
  return kids.filter((kid) => {
    if (kid.id === exceptId) return false
    const theirs = words(kid.name)
    const [short, long] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine]
    if (short.length > 0 && short.every((word) => long.includes(word))) return true
    const other = theirs.join(' ')
    return Math.abs(other.length - joined.length) <= allowed && distance(joined, other) <= allowed
  })
}
