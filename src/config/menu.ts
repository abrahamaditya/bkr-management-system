import { CalendarCheck2, CalendarDays, ChartColumn, ClipboardList, HandHeart, HeartHandshake, House, IdCard, Lock, Settings, Trophy, UserRoundCog, Users, type LucideIcon } from 'lucide-react'
import type { FeltName } from '../components/Felt'
import type { Role } from '../domain/account'
import { text } from '../text/id'
import { branch } from './current'

/** Latar dan warna ikon. Menu yang sama selalu memakai warna yang sama, di Hari Ini maupun di Menu. */
export const TINTS = {
  pink: ['var(--pink-soft)', 'var(--on-pink)'],
  cyan: ['var(--cyan-soft)', 'var(--on-cyan)'],
  amber: ['var(--amber-soft)', 'var(--on-amber)'],
  blue: ['var(--blue-soft)', 'var(--on-blue)'],
  purple: ['var(--purple-soft)', 'var(--on-purple)'],
  green: ['var(--green-soft)', 'var(--on-green)'],
} as const
export type Tint = keyof typeof TINTS
/** Warna yang lebih kuat dari pasangannya di TINTS, untuk kartu besar dan pintasan. */
export const POPS: Record<Tint, string> = {
  pink: 'var(--pop-pink)',
  cyan: 'var(--pop-cyan)',
  amber: 'var(--pop-amber)',
  blue: 'var(--pop-blue)',
  purple: 'var(--pop-purple)',
  green: 'var(--pop-green)',
}

export interface MenuItem {
  to: string
  label: string
  /** Untuk bagian bawah layar HP, yang ikonnya kecil dan berubah warna. */
  icon: LucideIcon
  /** Untuk kartu menu dan menu samping. */
  felt: FeltName
  tint: Tint
}
export interface MenuGroup {
  title: string | null
  items: MenuItem[]
}

export const MENU = {
  today: { to: '/', label: text.nav.today, icon: House, felt: 'house', tint: 'blue' },
  services: { to: '/kegiatan', label: text.nav.services, icon: CalendarDays, felt: 'calendar', tint: 'pink' },
  report: { to: '/rekap', label: text.report.title, icon: ChartColumn, felt: 'chart', tint: 'cyan' },
  kids: { to: '/anak', label: text.kids.title, icon: Users, felt: 'kids', tint: 'blue' },
  ranking: { to: '/peringkat', label: text.ranking.title, icon: Trophy, felt: 'trophy', tint: 'amber' },
  flock: { to: '/penggembalaan', label: text.flock.title, icon: HandHeart, felt: 'care', tint: 'pink' },
  cards: { to: '/kartu', label: text.cards.title, icon: IdCard, felt: 'idcard', tint: 'amber' },
  myRoster: { to: '/jadwal-saya', label: text.myRoster.title, icon: CalendarCheck2, felt: 'calendar-check', tint: 'blue' },
  roster: { to: '/jadwal', label: text.roster.title, icon: ClipboardList, felt: 'clipboard', tint: 'purple' },
  helpers: { to: '/pembina', label: text.helpers.title, icon: HeartHandshake, felt: 'helper', tint: 'pink' },
  accounts: { to: '/akun', label: text.accounts.title, icon: UserRoundCog, felt: 'key', tint: 'green' },
  closePeriod: { to: '/tutup-periode', label: text.period.menu, icon: Lock, felt: 'lock', tint: 'purple' },
  settings: { to: '/pengaturan', label: text.settings.title, icon: Settings, felt: 'gear', tint: 'cyan' },
} as const satisfies Record<string, MenuItem>

/** Yang dibuka dari bawah layar HP. Jadwal Saya adalah tab di Kegiatan (ServicePage). Sisanya ada di halaman Menu. */
export const TAB_PATHS: string[] = [MENU.today.to, MENU.kids.to, MENU.services.to, MENU.myRoster.to]

const { points, shepherding, cards, serviceSchedule } = branch.features
const when = (shown: boolean, ...items: MenuItem[]) => (shown ? items : [])

/** Satu susunan untuk menu samping di laptop dan halaman Menu di HP. */
export function menuGroups(role: Role | null): MenuGroup[] {
  const superadmin = role === 'superadmin'
  const groups: MenuGroup[] = [
    { title: null, items: [MENU.today, MENU.services, ...when(superadmin, MENU.report)] },
    {
      title: text.nav.groups.kids,
      items: [MENU.kids, ...when(points, MENU.ranking), ...when(shepherding, MENU.flock), ...when(cards, MENU.cards)],
    },
    { title: text.nav.groups.helpers, items: [...when(serviceSchedule, MENU.myRoster, MENU.roster), MENU.helpers, ...when(superadmin, MENU.accounts)] },
    { title: null, items: [...when(points && superadmin, MENU.closePeriod), MENU.settings] },
  ]
  return groups.filter((group) => group.items.length > 0)
}

/** Halaman yang tidak punya tempat sendiri di bawah layar HP, jadi tombol Menu yang menyala. */
export const underMenu = (pathname: string) =>
  pathname === '/menu' || Object.values(MENU).some(({ to }) => !TAB_PATHS.includes(to) && (pathname === to || pathname.startsWith(`${to}/`)))
