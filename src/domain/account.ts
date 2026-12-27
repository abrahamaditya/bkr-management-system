export type Role = 'pembina' | 'superadmin'

/** Data diri yang diisi sendiri saat pertama kali masuk (AK-9). */
export interface Profile {
  fullName: string
  nickname: string
  birthDate: string
  address: string
}
export const FIRST_BIRTH_YEAR = 1930

const words = (name: string) => name.trim().split(/\s+/).filter(Boolean)
const lower = (name: string) => words(name).join(' ').toLowerCase()

/** "Kak" selalu ditulis aplikasi, jadi yang ikut diketik dibuang. Database melakukan hal yang sama. */
export const cleanNickname = (typed: string) => words(typed).join(' ').replace(/^kak(ak)?( |$)/i, '')

/** Usulan nama panggilan dari nama lengkap, tanpa inisial dan gelar pendek. */
export const nicknameChoices = (fullName: string) => [...new Set(words(fullName.replace(/[.,]/g, ' ')))].filter((word) => word.length > 2).slice(0, 4)

/** null kalau tanggalnya tidak ada di kalender. */
export function toBirthDate(day: string, month: string, year: string): string | null {
  if (!/^\d{1,2}$/.test(day) || !month || !/^\d{4}$/.test(year)) return null
  const value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null
}

interface Candidate {
  id: string
  name: string
  birthDate: string | null
}
/**
 * PB-6: data pembina yang mungkin milik pemilik akun, yang paling mirip di depan.
 * `sure` berarti namanya sama persis, atau nama dan tanggal lahirnya cocok.
 */
export function likelyHelpers<T extends Candidate>(account: Pick<Profile, 'fullName' | 'nickname' | 'birthDate'>, helpers: T[]) {
  const full = lower(account.fullName)
  const known = new Set([...full.split(' '), account.nickname.toLowerCase()])
  return helpers
    .map((helper) => {
      const exact = lower(helper.name) === full
      const parts = lower(helper.name).split(' ')
      const similar = exact || parts.every((part) => known.has(part)) || parts[0] === account.nickname.toLowerCase() || full.startsWith(`${parts[0]} `)
      const sameBirth = helper.birthDate === account.birthDate
      return { helper, sure: exact || (similar && sameBirth), similar }
    })
    .filter((item) => item.similar)
    .sort((a, b) => Number(b.sure) - Number(a.sure) || a.helper.name.localeCompare(b.helper.name, 'id'))
    .map(({ helper, sure }) => ({ helper, sure }))
}
