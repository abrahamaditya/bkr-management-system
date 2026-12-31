import { LayoutGrid, ScanLine, UserRoundCheck } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useSession } from '../auth/session'
import { branch } from '../config/current'
import { MENU, menuGroups, underMenu, type MenuItem } from '../config/menu'
import { useData } from '../data/provider'
import { useScrollPosition } from '../lib/scroll'
import { useWide } from '../lib/wide'
import { text } from '../text/id'
import { Crash } from './Crash'
import { Felt } from './Felt'
import { SignOut } from './SignOut'
import { Avatar, CountBadge, DemoNote, keyStyle } from './ui'
import { ConnectionStrip } from './Unsent'

const AttendIcon = branch.features.scan ? ScanLine : UserRoundCheck
const TABS = [
  { ...MENU.today },
  { ...MENU.kids, label: text.nav.kids },
  { ...MENU.services },
  { to: '/menu', label: text.nav.menu, icon: LayoutGrid },
]

function Tab({ to, label, icon: Icon, active, count = 0 }: (typeof TABS)[number] & { active: boolean; count?: number }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-1 flex-col items-center justify-center text-xs font-bold ${active ? 'text-primary' : 'text-muted'}`}
    >
      <span className={`relative inline-flex h-8 w-13 items-center justify-center rounded-full transition-colors ${active ? 'bg-primary-soft' : ''}`}>
        <Icon size={23} strokeWidth={2.6} aria-hidden="true" />
        <CountBadge count={count} className="absolute -top-1.5 right-0.5" />
      </span>
      {label}
    </Link>
  )
}

const inside = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`)

/** HP: empat halaman yang paling sering dibuka, dengan tombol Absen di tengah. Melayang di atas isi halaman. */
function BottomBar() {
  const { pathname } = useLocation()
  const { pendingAccounts } = useData()
  const [today, kids, services, menu] = TABS as [(typeof TABS)[0], (typeof TABS)[0], (typeof TABS)[0], (typeof TABS)[0]]
  return (
    <nav aria-label={text.nav.label} className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex h-17 max-w-lg rounded-full bg-surface px-3 shadow-(--lift)">
      <Tab {...today} active={pathname === '/'} />
      <Tab {...kids} active={inside(pathname, kids.to)} />
      <NavLink to="/absen" className="flex flex-1 flex-col items-center justify-end pb-2 text-xs font-bold text-primary">
        <span className="key mb-0.5 size-16 min-h-0 p-0 ring-[5px] ring-surface" style={{ ...keyStyle('primary'), marginTop: -30 }}>
          <AttendIcon size={29} strokeWidth={2.6} aria-hidden="true" />
        </span>
        {text.nav.attend}
      </NavLink>
      <Tab {...services} active={inside(pathname, services.to) || pathname === MENU.myRoster.to} />
      <Tab {...menu} active={underMenu(pathname)} count={pendingAccounts} />
    </nav>
  )
}

/** Ikonnya sama dengan kartu menu itu di HP. Layar absen dibuka dari sebuah kegiatan, jadi Kegiatan yang menyala. */
function SideItem({ item: { to, label, felt }, count }: { item: MenuItem; count: number }) {
  const { pathname } = useLocation()
  const active = inside(pathname, to) || (to === MENU.services.to && inside(pathname, '/absen'))
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-10 items-center gap-3 rounded-2xl px-2 text-[0.95rem] transition-colors [@media(max-height:820px)]:min-h-8.5 [@media(max-height:700px)]:min-h-7.5! ${active ? 'bg-field font-extrabold shadow-[0_1px_3px_rgb(20_22_70/0.12)]' : 'font-semibold hover:bg-field/60'}`}
    >
      <Felt name={felt} className="size-7.5 [@media(max-height:820px)]:size-6.5 [@media(max-height:700px)]:size-6!" />
      <span className="flex-1">{label}</span>
      <CountBadge count={count} />
    </Link>
  )
}

/**
 * Laptop: semua halaman, dikelompokkan, di luar panel putih tempat isi halaman. Absen dibuka dari Hari Ini atau Kegiatan.
 * Pengaturan dan Keluar ada di kotak akun paling bawah.
 * Jarak antarkelompok harus jelas lebih besar daripada jarak antarmenu, dan judulnya menempel ke kelompoknya.
 */
function SideBar() {
  const { role, name } = useSession()
  const { pendingAccounts } = useData()
  const { pathname } = useLocation()
  const groups = menuGroups(role)
  const last = groups.at(-1)!.items.filter((item) => item !== MENU.settings)
  const inSettings = inside(pathname, MENU.settings.to)
  const items = (list: MenuItem[]) =>
    list.map((item) => <SideItem key={item.to} item={item} count={item.to === MENU.accounts.to ? pendingAccounts : 0} />)
  return (
    <nav aria-label={text.nav.label} className="sticky top-0 flex h-dvh w-62 shrink-0 flex-col px-3">
      <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-2xl px-2 pt-6 pb-1 [@media(max-height:820px)]:pt-4 [@media(max-height:700px)]:pt-3!">
        <img src="/logo-bkr.webp" alt="" width={30} height={30} />
        <span className="font-display text-[1.05rem] leading-tight font-bold">
          Absensi BKR
          <span className="block font-sans text-[0.8rem] leading-tight font-semibold text-muted">{branch.name}</span>
        </span>
      </Link>
      {/* Di laptop yang layarnya pendek, daftarnya digulir dan ujung bawahnya memudar. */}
      <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pt-5 pb-4 [mask-image:linear-gradient(to_bottom,#000_calc(100%-1rem),transparent)] [@media(max-height:820px)]:space-y-3.5 [@media(max-height:700px)]:space-y-3! [@media(max-height:820px)]:pt-2.5 [@media(max-height:820px)]:pb-2">
        {groups.slice(0, -1).map((group) => (
          <div key={group.items[0]!.to} role="group" aria-label={group.title ?? undefined}>
            {group.title && <p className="px-2 pb-1 text-[0.8rem] leading-tight font-bold text-muted">{group.title}</p>}
            {/* Tanpa jarak, menu yang disorot menempel ke menu yang sedang dibuka. */}
            <div className="grid gap-1 [@media(max-height:640px)]:gap-0.5">{items(group.items)}</div>
          </div>
        ))}
      </div>
      <div className="shrink-0 pt-1 pb-2.5 [@media(max-height:700px)]:pt-0! [@media(max-height:700px)]:pb-1.5!">
        {last.length > 0 && <div role="group" className="mb-2">{items(last)}</div>}
        <section aria-label={text.account.label} className="flex min-h-13 items-center gap-1.5 rounded-2xl bg-field py-1.5 pr-1 pl-2">
          <Avatar id={name} name={name} size={32} />
          <div className="min-w-0 flex-1 leading-tight">
            <p title={text.account.kak(name)} className="truncate text-[0.95rem] leading-tight font-bold">{text.account.kak(name)}</p>
            {role && <p className="truncate text-[0.8rem] text-muted">{text.account.roles[role]}</p>}
          </div>
          <div className="flex shrink-0">
            <Link
              to={MENU.settings.to}
              aria-label={MENU.settings.label}
              title={MENU.settings.label}
              aria-current={inSettings ? 'page' : undefined}
              className={`inline-flex size-8 items-center justify-center rounded-full ${inSettings ? 'bg-track text-ink' : 'text-muted hover:bg-line/60'}`}
            >
              <MENU.settings.icon size={19} strokeWidth={2.2} aria-hidden="true" />
            </Link>
            <SignOut iconOnly />
          </div>
        </section>
      </div>
    </nav>
  )
}

export function AppShell() {
  const wide = useWide()
  useScrollPosition()
  // Layar absen dan layar isian memakai bagian bawah HP untuk tombolnya sendiri.
  const { pathname } = useLocation()
  const focused = /^\/absen\/.|^\/akun\/.|^\/kegiatan\/.+\/laporan$|\/(baru|ubah|gabung|atur|tutup-periode)$/.test(pathname)
  return (
    <div className="lg:flex">
      {wide && <SideBar />}
      <main className={`flex min-h-dvh min-w-0 flex-1 flex-col lg:my-2.5 lg:mr-2.5 lg:min-h-[calc(100dvh-1.25rem)] lg:overflow-clip lg:rounded-[1.75rem] lg:bg-sheet lg:[--field:var(--surface)] ${focused ? '[--foot:1.5rem]' : '[--foot:8rem] lg:[--foot:3rem]'}`}>
        <DemoNote />
        <ConnectionStrip />
        {/* Menu tetap bisa dipakai untuk pindah dari halaman yang galat. */}
        <Crash key={pathname}>
          <Outlet />
        </Crash>
      </main>
      {!wide && !focused && <BottomBar />}
    </div>
  )
}
