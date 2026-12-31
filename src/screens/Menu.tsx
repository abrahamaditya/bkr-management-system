import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { Felt } from '../components/Felt'
import { Page } from '../components/Page'
import { SignOut } from '../components/SignOut'
import { Avatar, CountBadge } from '../components/ui'
import { branch } from '../config/current'
import { MENU, menuGroups, TAB_PATHS, TINTS, type MenuItem } from '../config/menu'
import { useData } from '../data/provider'
import { text } from '../text/id'

/** Di HP: semua halaman yang tidak ada di bawah layar, dikelompokkan sama seperti menu samping di laptop. */
export function Menu() {
  const { role, name } = useSession()
  const { pendingAccounts } = useData()
  const groups = menuGroups(role)
    .map((group) => ({ ...group, items: group.items.filter((item) => !TAB_PATHS.includes(item.to)) }))
    .filter((group) => group.items.length > 0)
  return (
    <Page title={text.nav.menu}>
      {role && (
        <section aria-label={text.account.label} className="flex items-center gap-3">
          <Avatar id={name} name={name} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl leading-tight break-words">{text.account.kak(name)}</h2>
            <p className="leading-tight text-muted">{text.account.roles[role]}</p>
          </div>
          <SignOut />
        </section>
      )}
      {groups.map((group) => (
        <section key={group.title ?? group.items[0]!.to} aria-label={group.title ?? undefined} className="mt-7">
          {group.title && <h2 className="mb-2.5 text-xl leading-tight">{group.title}</h2>}
          <ul className="grid grid-cols-2 gap-3">
            {group.items.map((item, i) => (
              <Tile key={item.to} item={item} wide={i % 2 === 0 && i === group.items.length - 1} count={item.to === MENU.accounts.to ? pendingAccounts : 0} />
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 text-center text-sm text-muted">{branch.appTitle}</p>
    </Page>
  )
}

/** wide: menu yang sendirian di barisnya memakai satu baris penuh. */
const Tile = ({ item: { to, label, felt, tint }, count, wide }: { item: MenuItem; count: number; wide: boolean }) => (
  <li className={wide ? 'col-span-full' : ''}>
    <Link to={to} className={`relative flex h-full items-center rounded-[1.75rem] ${wide ? 'min-h-21 gap-4 px-6 py-3' : 'min-h-33 flex-col justify-center gap-2.5 px-4 py-4 text-center'}`} style={{ background: TINTS[tint][0] }}>
      <Felt name={felt} className="size-15" />
      <span className="text-[0.95rem] leading-tight font-bold text-balance min-[360px]:text-[1.05rem]">{label}</span>
      <CountBadge count={count} className="absolute top-2.5 right-2.5" />
    </Link>
  </li>
)
