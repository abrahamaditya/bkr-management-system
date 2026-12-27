import { ChevronRight } from 'lucide-react'
import { memo, useMemo } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, ScopePicker } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { AddLink, Avatar } from '../components/ui'
import { branch } from '../config/current'
import type { KidSummary, Shepherd } from '../data/api'
import { useShepherds } from '../data/flock'
import { useData, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { kidFields, kidSorts } from '../domain/lists'
import { attendancePercent } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { ageText, completenessText, text } from '../text/id'

// AN-12: grup dan poin hanya di Arcadia, kartu hanya di MDL.
const { points, groups, cards, shepherding } = branch.features
const SORTS = kidSorts(points)

export function Kids() {
  const { scope } = useData()
  const { role } = useSession()
  const canPair = shepherding && role === 'superadmin'
  const kids = useKids(scope)
  const pairs = useShepherds(canPair).data
  return (
    <Page title={text.kids.title} actions={<><ScopePicker /><AddLink to="/anak/baru" label={text.kids.add} /></>}>
      <Loaded query={kids}>{(all) => <List kids={all} pairs={canPair ? (pairs ?? NO_PAIRS) : null} />}</Loaded>
    </Page>
  )
}
const NO_PAIRS: Shepherd[] = []

function List({ kids, pairs }: { kids: KidSummary[]; pairs: Shepherd[] | null }) {
  const { today } = useData()
  const fields = useMemo(() => kidFields(today, { groups, points, cards }, pairs), [today, pairs])
  const tools = useList(kids, { fields, sorts: SORTS, match: matchesSearch })
  return (
    <>
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} quick="umur" />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{kids.length === 0 ? text.kids.none : text.kids.empty}</NoMatch>}
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <LongList items={tools.shown}>{(kid) => <KidRow key={kid.id} kid={kid} today={today} sort={tools.sort} />}</LongList>
      </ul>
    </>
  )
}

/** Yang ditulis di bawah nama mengikuti urutan yang dipilih, jadi alasan urutannya terlihat. */
function detail(kid: KidSummary, today: string, sort: string) {
  if (sort === 'id') return kid.id
  if (sort === 'terakhir') return kid.last ? text.followUp.last(lastDate(kid.last, today)) : text.profile.attendanceCount(0)
  if (sort.startsWith('persen')) return text.followUp.attended(attendancePercent(kid.present, kid.possible) ?? 0, kid.present, kid.possible)
  if (sort === 'terdaftar') return text.kids.registered(formatMediumDate(kid.registered))
  const age = ageText(ageOn(kid.birthDate, today))
  return kid.groupName ? `${age}, ${kid.groupName}` : age
}

const KidRow = memo(function KidRow({ kid, today, sort }: { kid: KidSummary; today: string; sort: string }) {
  const notes = [cards && kid.completeness === 'kurang' && completenessText.kurang, cards && kid.cardPrinted && !kid.cardDelivered && text.kids.cardWaiting]
    .filter((note) => note !== false)
    .map((note, i) => (i > 0 ? note[0]!.toLowerCase() + note.slice(1) : note))
  const showsPoints = points && !sort.startsWith('hadir')
  return (
    <li className="[contain-intrinsic-size:auto_5.5rem] [content-visibility:auto]">
      <Link to={`/anak/${kid.id}`} className="card flex h-full w-full items-center gap-3 px-4 py-3 text-left hover:border-primary/50">
        <Avatar id={kid.id} name={kid.name} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg leading-tight font-extrabold">{kid.name}</span>
          <span className="block truncate text-[0.95rem] font-semibold text-muted">{detail(kid, today, sort)}</span>
          {notes.length > 0 && <span className="block text-sm leading-tight font-bold text-warn">{notes.join(', ')}</span>}
        </span>
        <span className="max-w-20 shrink-0 text-right leading-tight">
          <span className="block font-display text-xl font-bold text-primary tabular-nums">{showsPoints ? kid.points : kid.attended}</span>
          <span className="block text-xs font-bold text-muted">{showsPoints ? text.kids.points : text.kids.attended}</span>
        </span>
        <ChevronRight size={22} strokeWidth={3} className="text-muted" aria-hidden="true" />
      </Link>
    </li>
  )
})
