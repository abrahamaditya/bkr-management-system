type Age = { years: number; months: number } | null
/** Setiap filter dan urutan menanyakan umur seluruh anak berkali-kali, jadi hasilnya untuk satu hari diingat. */
const known = { today: '', ages: new Map<string, Age>() }

/** AN-4: umur dihitung dari tanggal lahir. Mengembalikan null kalau tanggalnya kosong atau tidak masuk akal. */
export function ageOn(birthDate: string | null | undefined, today: string): Age {
  if (!birthDate) return null
  if (known.today !== today) Object.assign(known, { today, ages: new Map() })
  let age = known.ages.get(birthDate)
  if (age === undefined) known.ages.set(birthDate, (age = countAge(birthDate, today)))
  return age
}

function countAge(birthDate: string, today: string): Age {
  const birth = parse(birthDate)
  const now = parse(today)
  if (!birth || !now) return null
  let months = (now.y - birth.y) * 12 + (now.m - birth.m)
  if (now.d < birth.d) months -= 1
  if (months < 0) return null
  return { years: Math.floor(months / 12), months }
}

function parse(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? { y, m, d } : null
}

/** Usulan rentang umur, menunggu keputusan pemilik aplikasi. */
export const AGE_RANGES = [
  { id: '0-3', min: 0, max: 3 },
  { id: '4-6', min: 4, max: 6 },
  { id: '7-9', min: 7, max: 9 },
  { id: '10-12', min: 10, max: 12 },
  { id: '13+', min: 13, max: Infinity },
] as const

export type AgeRangeId = (typeof AGE_RANGES)[number]['id']

export function ageRangeOf(birthDate: string | null | undefined, today: string): AgeRangeId | null {
  const age = ageOn(birthDate, today)
  if (!age) return null
  return AGE_RANGES.find((range) => age.years >= range.min && age.years <= range.max)?.id ?? null
}
