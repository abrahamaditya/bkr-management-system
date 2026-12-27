import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Page } from '../components/Page'
import { SignOut } from '../components/SignOut'
import { Avatar, CountBadge, TintedIcon } from '../components/ui'
import { branch } from '../config/current'
import { MENU, menuGroups, TAB_PATHS, type MenuItem } from '../config/menu'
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
    <Page title={text.nav.menu} width="2xl">
      {role && (
        <section aria-label={text.account.label} className="card mt-2 flex items-center gap-3 p-3">
          <Avatar id={name} name={name} size={44} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-tight break-words">{text.account.kak(name)}</h2>
            <p className="leading-tight text-muted">{text.account.roles[role]}</p>
          </div>
          <SignOut />
        </section>
      )}
      {groups.map((group) => (
        <section key={group.title ?? group.items[0]!.to} aria-label={group.title ?? undefined} className="mt-4">
          {group.title && <h2 className="mb-1.5 text-base text-muted">{group.title}</h2>}
          <ul className="card divide-y-2 divide-line overflow-hidden">
            {group.items.map((item) => (
              <Row key={item.to} item={item} count={item.to === MENU.accounts.to ? pendingAccounts : 0} />
            ))}
          </ul>
        </section>
      ))}
      <KidTrio className="mx-auto mt-8 w-36" />
      <p className="mt-2 text-center text-sm font-semibold text-muted">{branch.appTitle}</p>
    </Page>
  )
}

const Row = ({ item, count }: { item: MenuItem; count: number }) => (
  <li>
    <Link to={item.to} className="flex min-h-14 items-center gap-3 px-3 py-1.5 hover:bg-canvas">
      <TintedIcon icon={item.icon} tint={item.tint} size={40} />
      <span className="flex-1 text-lg leading-tight font-extrabold">{item.label}</span>
      <CountBadge count={count} />
      <ChevronRight size={22} strokeWidth={3} aria-hidden="true" className="text-muted" />
    </Link>
  </li>
)
