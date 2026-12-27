import { LayoutGrid, ScanLine, UserRoundCheck } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useSession } from '../auth/session'
import { branch } from '../config/current'
import { MENU, menuGroups, underMenu } from '../config/menu'
import { useData } from '../data/provider'
import { useScrollPosition } from '../lib/scroll'
import { useWide } from '../lib/wide'
import { text } from '../text/id'
import { Crash } from './Crash'
import { SignOut } from './SignOut'
import { Avatar, CountBadge, DemoNote, keyStyle } from './ui'
import { ConnectionStrip } from './Unsent'
import { UpdatePrompt } from './UpdatePrompt'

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
      className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-extrabold ${active ? 'text-primary' : 'text-muted'}`}
    >
      <span className="relative">
        <Icon size={25} strokeWidth={2.6} aria-hidden="true" />
        <CountBadge count={count} className="absolute -top-2 left-4" />
      </span>
      {label}
    </Link>
  )
}

/** HP: empat halaman yang paling sering dibuka, dengan tombol Absen di tengah. */
function BottomBar() {
  const { pathname } = useLocation()
  const { pendingAccounts } = useData()
  const [today, kids, services, menu] = TABS as [(typeof TABS)[0], (typeof TABS)[0], (typeof TABS)[0], (typeof TABS)[0]]
  const inside = (to: string) => pathname === to || pathname.startsWith(`${to}/`)
  return (
    <nav aria-label={text.nav.label} className="fixed inset-x-0 bottom-0 z-20 flex border-t-2 border-line bg-surface px-2 pb-[env(safe-area-inset-bottom)]">
      <Tab {...today} active={pathname === '/'} />
      <Tab {...kids} active={inside(kids.to)} />
      <NavLink to="/absen" className="flex min-h-14 flex-1 flex-col items-center justify-end pb-2 text-xs font-extrabold text-primary">
        <span className="key mt-0 mb-1 size-15 min-h-0 rounded-full! p-0 ring-4 ring-surface" style={{ ...keyStyle('primary'), marginTop: -26 }}>
          <AttendIcon size={27} strokeWidth={2.6} aria-hidden="true" />
        </span>
        {text.nav.attend}
      </NavLink>
      <Tab {...services} active={inside(services.to)} />
      <Tab {...menu} active={underMenu(pathname)} count={pendingAccounts} />
    </nav>
  )
}

/** Laptop: semua halaman, dikelompokkan. Tombol Absen di atas karena paling sering dipakai. */
function SideBar() {
  const { role, name } = useSession()
  const { pendingAccounts } = useData()
  return (
    <nav aria-label={text.nav.label} className="sticky top-0 flex h-dvh w-66 shrink-0 flex-col border-r-2 border-line bg-surface">
      <div className="shrink-0 px-4 pt-4 [@media(max-height:780px)]:pt-2.5">
        <Link to="/" className="flex items-center gap-3 rounded-2xl">
          <img src="/logo-bkr.webp" alt="" width={48} height={48} />
          <span className="font-display text-xl leading-tight font-bold">
            Absensi BKR
            <span className="block text-base font-semibold text-muted">{branch.name}</span>
          </span>
        </Link>
        <Link to="/absen" className="key mt-3 w-full [@media(max-height:780px)]:mt-2 [@media(max-height:780px)]:min-h-11" style={keyStyle('primary')}>
          <AttendIcon size={24} strokeWidth={2.6} aria-hidden="true" />
          {text.nav.attend}
        </Link>
      </div>
      {/* Di laptop yang layarnya pendek, daftarnya digulir dan ujung bawahnya memudar. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4 [mask-image:linear-gradient(to_bottom,#000_calc(100%-1rem),transparent)]">
        {menuGroups(role).map((group, i) => (
          <div key={group.title ?? group.items[0]!.to} role="group" aria-label={group.title ?? undefined} className={i > 0 && !group.title ? 'mt-2' : ''}>
            {group.title && <p className="px-3 pt-3 pb-1 text-sm font-extrabold text-muted [@media(max-height:780px)]:pt-2 [@media(max-height:780px)]:pb-0">{group.title}</p>}
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex min-h-10 items-center gap-3 rounded-xl px-3 font-extrabold [@media(max-height:780px)]:min-h-8.5 ${isActive ? 'bg-primary-soft text-primary' : 'text-ink/75 hover:bg-canvas'}`
                }
              >
                <Icon size={22} strokeWidth={2.6} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {to === MENU.accounts.to && <CountBadge count={pendingAccounts} />}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
      {role && (
        <section aria-label={text.account.label} className="flex shrink-0 items-center gap-2.5 border-t-2 border-line py-2.5 pr-2 pl-4 [@media(max-height:780px)]:py-1.5">
          <Avatar id={name} name={name} size={40} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-extrabold">{text.account.kak(name)}</p>
            <p className="text-sm text-muted">{text.account.roles[role]}</p>
          </div>
          <SignOut iconOnly />
        </section>
      )}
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
      <main className={`min-w-0 flex-1 ${focused ? '' : 'pb-28 lg:pb-10'}`}>
        <DemoNote />
        <ConnectionStrip />
        {/* Menu tetap bisa dipakai untuk pindah dari halaman yang galat. */}
        <Crash key={pathname}>
          <Outlet />
        </Crash>
      </main>
      {!wide && !focused && <BottomBar />}
      <UpdatePrompt />
    </div>
  )
}
