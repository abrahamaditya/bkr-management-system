import { CalendarCheck2, CalendarDays, ChartColumn, ClipboardList, FileCheck2, HandHeart, HeartHandshake, House, IdCard, Lock, MessageCircle, Settings, Trophy, UserRoundCog, Users, type LucideIcon } from 'lucide-react'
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

export interface MenuItem {
  to: string
  label: string
  icon: LucideIcon
  tint: Tint
}
export interface MenuGroup {
  title: string | null
  items: MenuItem[]
}

export const MENU = {
  today: { to: '/', label: text.nav.today, icon: House, tint: 'blue' },
  services: { to: '/kegiatan', label: text.nav.services, icon: CalendarDays, tint: 'pink' },
  report: { to: '/laporan', label: text.report.title, icon: ChartColumn, tint: 'cyan' },
  kids: { to: '/anak', label: text.kids.title, icon: Users, tint: 'blue' },
  ranking: { to: '/peringkat', label: text.ranking.title, icon: Trophy, tint: 'amber' },
  flock: { to: '/penggembalaan', label: text.flock.title, icon: HandHeart, tint: 'pink' },
  followUp: { to: '/follow-up', label: text.followUp.title, icon: MessageCircle, tint: 'green' },
  cards: { to: '/kartu', label: text.cards.title, icon: IdCard, tint: 'amber' },
  myRoster: { to: '/jadwal-saya', label: text.myRoster.title, icon: CalendarCheck2, tint: 'blue' },
  roster: { to: '/jadwal', label: text.roster.title, icon: ClipboardList, tint: 'purple' },
  helpers: { to: '/pembina', label: text.helpers.title, icon: HeartHandshake, tint: 'pink' },
  reportPosts: { to: '/koordinator', label: text.reportPosts.title, icon: FileCheck2, tint: 'cyan' },
  accounts: { to: '/akun', label: text.accounts.title, icon: UserRoundCog, tint: 'green' },
  closePeriod: { to: '/tutup-periode', label: text.period.menu, icon: Lock, tint: 'purple' },
  settings: { to: '/pengaturan', label: text.settings.title, icon: Settings, tint: 'cyan' },
} as const satisfies Record<string, MenuItem>

/** Yang selalu terlihat di bawah layar HP. Sisanya ada di halaman Menu. */
export const TAB_PATHS: string[] = [MENU.today.to, MENU.kids.to, MENU.services.to]

const { points, shepherding, followUp, cards, serviceSchedule, serviceReport } = branch.features
const when = (shown: boolean, ...items: MenuItem[]) => (shown ? items : [])

/** Satu susunan untuk menu samping di laptop dan halaman Menu di HP. */
export function menuGroups(role: Role | null): MenuGroup[] {
  const superadmin = role === 'superadmin'
  const groups: MenuGroup[] = [
    { title: null, items: [MENU.today, MENU.services, MENU.report] },
    {
      title: text.nav.groups.kids,
      items: [MENU.kids, ...when(points, MENU.ranking), ...when(shepherding, MENU.flock), ...when(followUp, MENU.followUp), ...when(cards, MENU.cards)],
    },
    { title: text.nav.groups.helpers, items: [...when(serviceSchedule, MENU.myRoster, MENU.roster), MENU.helpers, ...when(serviceReport && superadmin, MENU.reportPosts), ...when(superadmin, MENU.accounts)] },
    { title: null, items: [...when(points && superadmin, MENU.closePeriod), MENU.settings] },
  ]
  return groups.filter((group) => group.items.length > 0)
}

/** Halaman yang tidak punya tempat sendiri di bawah layar HP, jadi tombol Menu yang menyala. */
export const underMenu = (pathname: string) =>
  pathname === '/menu' || Object.values(MENU).some(({ to }) => !TAB_PATHS.includes(to) && (pathname === to || pathname.startsWith(`${to}/`)))
