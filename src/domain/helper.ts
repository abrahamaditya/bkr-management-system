import { cleanNickname } from './account'

/** Pilihan awal, diambil dari lembar jadwal MDL. Superadmin bisa menulis yang lain. */
export const DUTIES = ['Doa', 'Perlengkapan', 'Soundman', 'Media', 'Usher', 'WL', 'Singer', 'Pemusik', 'Firman', 'Asisten', 'Laporan']
export const TEAMS = ['Pasukan 1', 'Pasukan 2', 'Pasukan 3', 'Pasukan 4', 'Pasukan 5', 'Pasukan 6', 'English Service']

/** PB-8 */
export const STANDINGS = ['pembina', 'asisten', 'aktivis'] as const
/** Nilai KOM dan COOL untuk yang belum ikut. */
export const NOT_YET = 'Belum'
export const KOMS = ['KOM Junior', 'KOM 100', 'KOM 200', 'KOM 300', 'KOM 400']
export const COOLS = ['Anak', 'JC', 'Youth', 'Umum', 'Media']

export type TeamPost = 'koordinator' | 'wakil' | 'penggerak'
const POSTS: TeamPost[] = ['koordinator', 'wakil', 'penggerak']
/** Pasukan setiap ibadah, dan pengurus setiap ibadah. */
export interface TeamBook {
  teams: { name: string; service: string; time: string }[]
  posts: { service: string; post: TeamPost; helperId: string }[]
}
export interface Membership {
  team: string
  post: TeamPost | null
  /** Ibadah yang dilayani pasukan ini. */
  services: { name: string; time: string }[]
}
const plain = (name: string) => name.trim().toLowerCase()
interface Called {
  name: string
  nickname: string | null
}
/** Nama panggilan yang perlu ditulis di samping namanya. Null kalau sama dengan kata pertama namanya, karena sudah terbaca di sana. */
export const calledAs = ({ name, nickname }: Called) => (nickname && ![plain(name), plain(name).split(' ')[0]].includes(plain(nickname)) ? nickname : null)
/** Pembina dicari dengan nama atau nama panggilannya. */
export function matchesHelper({ name, nickname }: Called, query: string) {
  const needle = plain(cleanNickname(query))
  return plain(name).includes(needle) || plain(nickname ?? '').includes(needle)
}
const place = (team: string) => (TEAMS.includes(team) ? TEAMS.indexOf(team) : TEAMS.length)
export const byTeam = (a: string, b: string) => place(a) - place(b) || a.localeCompare(b, 'id', { numeric: true })

/** PB-7: pasukan yang dipilih di datanya, ditambah pasukan yang ibadahnya ia urus. Ibadah tanpa pasukan disebut dengan namanya sendiri. */
export function membershipsOf(helper: { id: string; teams: string[] }, book: TeamBook | undefined): Membership[] {
  const own = (book?.posts ?? []).filter((item) => item.helperId === helper.id)
  const teamOf = (service: string) => book?.teams.find((item) => plain(item.service) === plain(service))?.name ?? service
  const names = [...new Set([...helper.teams, ...own.map((item) => teamOf(item.service))])]
  return names
    .map((team) => ({
      team,
      post: POSTS.find((post) => own.some((item) => item.post === post && teamOf(item.service) === team)) ?? null,
      services: (book?.teams ?? []).filter((item) => item.name === team).map(({ service, time }) => ({ name: service, time })),
    }))
    .sort((a, b) => byTeam(a.team, b.team))
}

/** Pilihan awal ditambah semua yang sudah dipakai, tanpa dobel. */
export const optionsWith = (base: string[], used: string[]) => [
  ...base,
  ...[...new Set(used)].filter((item) => !base.includes(item)).sort((a, b) => a.localeCompare(b, 'id', { numeric: true })),
]
