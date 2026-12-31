import { memo, useMemo } from 'react'
import { useSession } from '../auth/session'
import { Loaded, ScopePicker } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { LinkRow, Rows } from '../components/rows'
import { AddLink, Avatar, OneTimeTag } from '../components/ui'
import { branch } from '../config/current'
import type { KidSummary, Shepherd } from '../data/api'
import { useShepherds } from '../data/flock'
import { useData, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { kidFields, kidSorts } from '../domain/lists'
import { attendancePercent } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { ageText, text } from '../text/id'
import { KidMarks } from './KidNotices'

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
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{kids.length === 0 ? text.kids.none : text.kids.empty}</NoMatch>
      ) : (
        <Rows head={[text.kids.name, showsPoints(tools.sort) ? text.kids.pointsColumn : text.kids.attendedColumn]}>
          <Searched query={tools.search}>
            <LongList items={tools.shown}>{(kid) => <KidRow key={kid.id} kid={kid} today={today} sort={tools.sort} />}</LongList>
          </Searched>
        </Rows>
      )}
    </>
  )
}

/** Yang ditulis di bawah nama mengikuti urutan yang dipilih, jadi alasan urutannya terlihat. */
function detail(kid: KidSummary, today: string, sort: string) {
  if (sort === 'terakhir') return kid.last ? text.followUp.last(lastDate(kid.last, today)) : text.profile.attendanceCount(0)
  if (sort.startsWith('persen')) return text.followUp.attended(attendancePercent(kid.present, kid.possible) ?? 0, kid.present, kid.possible)
  if (sort === 'terdaftar') return text.kids.registered(formatMediumDate(kid.registered))
  const age = ageText(ageOn(kid.birthDate, today))
  return kid.groupName ? `${age}, ${kid.groupName}` : age
}

const showsPoints = (sort: string) => points && !sort.startsWith('hadir')

const KidRow = memo(function KidRow({ kid, today, sort }: { kid: KidSummary; today: string; sort: string }) {
  const [number, unit] = showsPoints(sort) ? [kid.points, text.kids.points] : [kid.attended, text.kids.attended]
  return (
    <LinkRow
      to={`/anak/${kid.id}`}
      lead={<Avatar id={kid.id} name={kid.name} />}
      title={kid.name}
      under={<span className="tabular-nums"><Highlight>{kid.id}</Highlight></span>}
      end={<span className="min-w-9 shrink-0 text-right font-display text-lg font-bold tabular-nums">{number}<span className="sr-only"> {unit}</span></span>}
    >
      {detail(kid, today, sort)}
      {kid.oneTime && <span className="ml-2"><OneTimeTag /></span>}
      {cards && <KidMarks data={kid.completeness === 'kurang'} card={kid.cardPrinted && !kid.cardDelivered} />}
    </LinkRow>
  )
})
