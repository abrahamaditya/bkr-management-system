import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded, ScopePicker } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { KidContact, lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { CountTabs } from '../components/ui'
import type { FollowUpKid, FollowUpList } from '../data/api'
import { useShepherds } from '../data/flock'
import { useData } from '../data/provider'
import { useFollowUp } from '../data/report'
import { matchesSearch } from '../domain/kid'
import { ageField, ageSorts, batchField, exactAgeField, lastField, lastSort, mobileField, nameSort, percentField, percentSorts, shepherdField } from '../domain/lists'
import { attendancePercent } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { text } from '../text/id'

const LISTS = ['never', 'rare', 'cards'] as const
type ListId = (typeof LISTS)[number]
const PARAM: Record<ListId, string> = { never: 'belum-hadir', rare: 'di-bawah-50', cards: 'kartu' }

/** FU-1, hanya di MDL. */
export function FollowUp() {
  const { scope } = useData()
  const query = useFollowUp(scope)
  const [params, setParams] = useSearchParams()
  const shown = LISTS.find((id) => PARAM[id] === params.get('daftar')) ?? 'never'
  return (
    <Page title={text.followUp.title} width="3xl" actions={<ScopePicker />}>
      <div className="mt-2">
        <CountTabs
          label={text.followUp.lists}
          items={LISTS.map((id) => ({
            title: text.followUp.tabs[id],
            count: query.data?.[id].length,
            active: shown === id,
            onClick: () => setParams({ daftar: PARAM[id] }, { replace: true }),
          }))}
        />
      </div>
      <Loaded query={query}>{(data) => <List key={shown} id={shown} data={data} scope={scope} />}</Loaded>
    </Page>
  )
}

const SORTS = [nameSort<FollowUpKid>(), ...percentSorts<FollowUpKid>().reverse(), lastSort<FollowUpKid>(), ...ageSorts<FollowUpKid>()]

function List({ id, data, scope }: { id: ListId; data: FollowUpList; scope: string }) {
  const { today } = useData()
  const { role } = useSession()
  const pairs = useShepherds(role === 'superadmin').data
  const kids = data[id]
  const fields = useMemo(
    () => [
      // Kartu dibagikan per batch, jadi daftarnya bisa dipersempit ke satu batch.
      ...(id === 'cards' ? [batchField(kids)] : []),
      ageField<FollowUpKid>(today),
      exactAgeField<FollowUpKid>(today),
      ...(id === 'never' ? [] : [percentField<FollowUpKid>()]),
      lastField<FollowUpKid>(),
      mobileField<FollowUpKid>(),
      ...(pairs ? [shepherdField<FollowUpKid>(pairs)] : []),
    ],
    [id, kids, today, pairs],
  )
  const tools = useList(kids, { fields, sorts: id === 'never' ? NEVER_SORTS : SORTS, match: matchesSearch })
  if (id !== 'cards' && data.days === 0) return <Empty title={text.report.empty(text.scope.name(scope))} />
  if (kids.length === 0) return <Empty title={text.followUp.empty[id]} />
  return (
    <section aria-label={text.followUp.tabs[id]} className="mt-4">
      <p className="text-muted">
        {text.followUp.about[id](text.scope.name(scope))} {id !== 'cards' && data.through && text.followUp.through(formatMediumDate(data.through))}
      </p>
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} quick={id === 'cards' ? 'batch' : 'umur'} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{text.kids.empty}</NoMatch>}
      <ul className="grid gap-3">
        <LongList items={tools.shown}>{(kid) => <Row key={kid.id} kid={kid} id={id} />}</LongList>
      </ul>
    </section>
  )
}
const NEVER_SORTS = SORTS.filter((sort) => !sort.id.startsWith('persen'))

const Empty = ({ title }: { title: string }) => (
  <div className="flex flex-col items-center py-14 text-center">
    <KidTrio className="w-52" />
    <h2 className="mt-4 text-2xl">{title}</h2>
  </div>
)

function Row({ kid, id }: { kid: FollowUpKid; id: ListId }) {
  const { today } = useData()
  const last = kid.last && lastDate(kid.last, today)
  return (
    <KidContact
      kid={kid}
      facts={[
        id === 'cards' && kid.batch !== null && text.cards.batch(kid.batch),
        id === 'rare' && text.followUp.attended(attendancePercent(kid.present, kid.possible) ?? 0, kid.present, kid.possible),
        last ? text.followUp.last(last) : id === 'cards' && text.profile.attendanceCount(0),
      ]}
    />
  )
}
