import { History, ListChecks } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Chart } from '../components/charts'
import { serviceLook } from '../components/serviceLook'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { SubHeader } from '../components/form'
import { Frame } from '../components/Frame'
import { KidContact, lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { RowArrow, Rows } from '../components/rows'
import { Avatar, keyStyle, QUIET, Tabs } from '../components/ui'
import type { FlockHelper, FlockKid, FlockOverview, HelperFlock } from '../data/api'
import { useFlockOverview, useHelperFlock, useMyFlock } from '../data/flock'
import { useData } from '../data/provider'
import { flockSummary, oneDecimal } from '../domain/flock'
import { matchesSearch } from '../domain/kid'
import { ageField, ageSorts, birthMonthField, exactAgeField, FLOCK_SORTS, flockFields, lastField, lastSort, mobileField, nameSort, percentField, percentSorts, usualField } from '../domain/lists'
import { attendancePercent } from '../domain/report'
import { dotted, formatMediumDate } from '../domain/time'
import { text } from '../text/id'
import { MissingHelper } from './Helpers'

const copy = text.flock
const EVERYONE = 'semua'
const HistoryLink = (
  <Link to="/penggembalaan/riwayat" aria-label={copy.history.title} className={`${QUIET} whitespace-nowrap`}>
    <History size={20} strokeWidth={2.6} aria-hidden="true" className="max-sm:hidden" />
    <span className="sm:hidden">{copy.history.short}</span>
    <span className="max-sm:hidden">{copy.history.title}</span>
  </Link>
)

export function Flock() {
  const { role } = useSession()
  const [params, setParams] = useSearchParams()
  const everyone = role === 'superadmin' && params.get('lihat') === EVERYONE
  return (
    <Page title={copy.title} actions={everyone && HistoryLink}>
      {role === 'superadmin' && (
        <div className="mb-5">
          <Tabs
            label={copy.views}
            items={[
              { title: copy.mine, active: !everyone, onClick: () => setParams({}, { replace: true }) },
              { title: copy.everyone, active: everyone, onClick: () => setParams({ lihat: EVERYONE }, { replace: true }) },
            ]}
          />
        </div>
      )}
      {everyone ? <Everyone /> : <Mine />}
    </Page>
  )
}

/** GB-5: angkanya tidak mengikuti tahun yang sedang dipilih di layar lain. */
const Through = ({ date }: { date: string | null }) => <p className="mt-6 text-[0.95rem] text-muted">{date ? copy.through(formatMediumDate(date)) : copy.notYet}</p>

const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col items-center py-12 text-center">
    <KidTrio className="w-56" />
    <h2 className="mt-4 text-2xl leading-tight text-balance">{title}</h2>
    {children}
  </div>
)

function Mine() {
  const { role } = useSession()
  return (
    <Loaded query={useMyFlock()}>
      {({ linked, through, kids }) =>
        !linked ? (
          <Empty title={text.myRoster.notLinked}>
            <p className="mt-1 max-w-sm text-lg text-muted">{text.myRoster.notLinkedBody}</p>
            {role === 'superadmin' && <Link to="/akun" className="key mt-5" style={keyStyle('primary')}>{text.myRoster.connect}</Link>}
          </Empty>
        ) : kids.length === 0 ? (
          <Empty title={copy.none}>
            <p className="mt-1 max-w-sm text-lg text-muted">{copy.noneBody}</p>
          </Empty>
        ) : (
          <>
            <KidList kids={kids} />
            <Through date={through} />
          </>
        )
      }
    </Loaded>
  )
}

const KID_SORTS = [nameSort<FlockKid>(), ...percentSorts<FlockKid>().reverse(), lastSort<FlockKid>(), ...ageSorts<FlockKid>()]

function KidList({ kids }: { kids: FlockKid[] }) {
  const { today } = useData()
  const fields = useMemo(
    () => [ageField<FlockKid>(today), exactAgeField<FlockKid>(today), percentField<FlockKid>(), lastField<FlockKid>(), usualField(kids), birthMonthField<FlockKid>(), mobileField<FlockKid>()],
    [today, kids],
  )
  const tools = useList(kids, { fields, sorts: KID_SORTS, match: matchesSearch })
  return (
    <section aria-label={copy.kids} className="mt-5">
      <h2 className="sr-only">{copy.kids}</h2>
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{text.kids.empty}</NoMatch>}
      {tools.shown.length > 0 && <Rows><Searched query={tools.search}>
        {tools.shown.map((kid) => {
          const percent = attendancePercent(kid.present, kid.possible)
          return (
            <KidContact
              key={kid.id}
              kid={kid}
              facts={[
                percent !== null && text.followUp.attended(percent, kid.present, kid.possible),
                kid.last ? text.followUp.last(lastDate(kid.last, today)) : text.profile.attendanceCount(0),
                kid.usual && copy.usual(kid.usual.name, dotted(kid.usual.time)),
              ]}
            />
          )
        })}
      </Searched></Rows>}
    </section>
  )
}

const Everyone = () => <Loaded query={useFlockOverview()}>{(data) => <Overview data={data} />}</Loaded>

/** Di layar lebar, setiap kakak menjadi satu baris tabel supaya angkanya mudah dibandingkan. */
const TABLE = 'xl:grid xl:grid-cols-[minmax(0,1.5fr)_3rem_5.5rem_5.5rem_minmax(0,1.2fr)_6.5rem_5.5rem_1.5rem] xl:items-center xl:gap-3 xl:px-4'

function Overview({ data: { through, helpers, unassigned } }: { data: FlockOverview }) {
  const fields = useMemo(() => flockFields(helpers), [helpers])
  const tools = useList(helpers, { fields, sorts: FLOCK_SORTS, match: matchesSearch })
  const { shown } = tools
  const [busy, free] = [shown.filter((helper) => helper.kids > 0), shown.filter((helper) => helper.kids === 0)]
  const assigned = helpers.reduce((sum, helper) => sum + helper.kids, 0)
  return (
    <>
      <p className="mt-4 font-bold">{copy.assigned(assigned, assigned + unassigned.length)}</p>
      {unassigned.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-bold text-warn">{copy.unassigned(unassigned.length)}</summary>
          <ul className="card flex flex-wrap gap-x-5 px-4 py-2">
            <LongList items={unassigned}>{(kid) => (
              <li key={kid.id}>
                <Link to={`/anak/${kid.id}`} className="inline-block min-h-11 content-center font-bold text-primary">{kid.name}</Link>
              </li>
            )}</LongList>
          </ul>
        </details>
      )}
      <div className="mt-4"><ListBar tools={tools} count={text.helpers.count} search={text.helpers.searchLabel} /></div>
      <ListCount tools={tools} count={text.helpers.count} />
      {shown.length === 0 && <NoMatch tools={tools}>{helpers.length === 0 ? text.helpers.none : text.helpers.empty}</NoMatch>}
      <Searched query={tools.search}>
      {busy.length > 0 && (
        <section aria-label={copy.withKids(busy.length)} className="mt-3">
          <h2 className="mb-3 text-lg">{copy.withKids(busy.length)}</h2>
          <div className="xl:card xl:overflow-hidden">
            <div aria-hidden="true" className={`hidden border-b border-line bg-canvas py-2 text-sm leading-tight font-bold text-muted ${TABLE}`}>
              {Object.values(copy.columns).map((label) => <span key={label}>{label}</span>)}
            </div>
            <ul className="grid gap-3 xl:block xl:divide-y xl:divide-line">
              {busy.map((helper) => <HelperRow key={helper.id} helper={helper} />)}
            </ul>
          </div>
        </section>
      )}
      {free.length > 0 && (
        <section aria-label={copy.withoutKids(free.length)} className="mt-10">
          <h2 className="mb-3 text-lg">{copy.withoutKids(free.length)}</h2>
          <ul className="card flex flex-wrap gap-x-5 px-4 py-2">
            {free.map((helper) => (
              <li key={helper.id}>
                <Link to={`/penggembalaan/${helper.id}`} className="inline-block min-h-11 content-center font-bold text-primary">
                  <Highlight>{helper.name}</Highlight>{!helper.active && copy.inactive('')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      </Searched>
      <Through date={through} />
    </>
  )
}

const Inactive = () => <span className="block text-[0.95rem] leading-snug font-bold text-muted">{text.helpers.inactive}</span>

function HelperRow({ helper }: { helper: FlockHelper }) {
  const { perDay, percent, favorite } = flockSummary(helper)
  const cells: [string, string][] = [
    [copy.columns.kids, String(helper.kids)],
    [copy.columns.age, helper.averageAge === null ? copy.unknown : copy.years(oneDecimal(helper.averageAge))],
    [copy.columns.time, helper.averageTime === null ? copy.unknown : dotted(helper.averageTime)],
    [copy.columns.favorite, favorite ? text.roster.serviceAt(favorite.name, dotted(favorite.time)) : copy.unknown],
    [copy.columns.perDay, perDay === null ? copy.unknown : copy.times(oneDecimal(perDay))],
    [copy.columns.attendance, percent === null ? copy.unknown : `${oneDecimal(percent)}%`],
  ]
  return (
    <li className="max-xl:card max-xl:overflow-hidden">
      <Link to={`/penggembalaan/${helper.id}`} className={`block px-4 py-4.5 hover:bg-canvas xl:py-3 ${TABLE}`}>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar id={helper.id} name={helper.name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 row-title"><Highlight>{helper.name}</Highlight></span>
            <span aria-hidden="true" className="block text-[0.95rem] leading-snug text-muted xl:hidden">{text.kids.count(helper.kids)}</span>
            {!helper.active && <Inactive />}
          </span>
          <span className="xl:hidden"><RowArrow /></span>
        </span>
        <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-3 pl-14 sm:grid-cols-4 xl:contents">
          {cells.map(([label, value]) => (
            <div key={label} className={label === copy.columns.kids ? 'sr-only xl:not-sr-only' : label === copy.columns.favorite ? 'order-last col-span-2 sm:col-span-4 xl:order-none xl:col-span-1' : ''}>
              <dt className="text-sm leading-tight text-muted xl:sr-only">{label}</dt>
              <dd className="leading-snug font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <span className="hidden xl:block"><RowArrow /></span>
      </Link>
    </li>
  )
}

export function HelperFlockScreen() {
  const { helperId = '' } = useParams()
  return <Loaded page query={useHelperFlock(helperId)}>{(data) => (data ? <Detail data={data} /> : <MissingHelper />)}</Loaded>
}

function Detail({ data: { through, helper, kids } }: { data: HelperFlock }) {
  const { attendance, perDay, percent } = flockSummary(helper)
  const stats: [string, string][] = [
    [copy.ageLong(helper.aged, helper.kids), helper.averageAge === null ? copy.unknown : copy.years(oneDecimal(helper.averageAge))],
    [copy.timeLong, helper.averageTime === null ? copy.unknown : dotted(helper.averageTime)],
    [copy.perDayLong, perDay === null ? copy.unknown : copy.times(oneDecimal(perDay))],
    [percent === null ? copy.columns.attendance : copy.attendanceLong(helper.present, helper.possible), percent === null ? copy.unknown : `${oneDecimal(percent)}%`],
  ]
  return (
    <Frame head={<SubHeader title={helper.name} fallback={`/penggembalaan?lihat=${EVERYONE}`}>{!helper.active && <Inactive />}</SubHeader>}>
      <Link to={`/penggembalaan/${helper.id}/atur`} className="key w-full sm:w-auto" style={keyStyle('primary')}>
        <ListChecks size={22} strokeWidth={2.8} aria-hidden="true" />
        {copy.assign}
      </Link>
      {kids.length === 0 ? (
        <Empty title={copy.noneFor(helper.name)}>{null}</Empty>
      ) : (
        <>
          <dl className="card mt-6 grid grid-cols-2 gap-x-6 gap-y-6 p-5 sm:p-6 lg:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-[0.95rem] leading-snug text-muted">{label}</dt>
                <dd className="font-display text-2xl leading-tight font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {attendance > 0 && (
            <section aria-label={copy.services} className="card mt-5 p-5 sm:p-6">
              <h2 className="mb-3 text-lg leading-tight">{copy.services}</h2>
              <Chart
                section={{
                  id: 'gembala',
                  tint: 'pink',
                  title: copy.services,
                  kind: 'bars',
                  marks: helper.services.map((service) => ({
                    label: text.roster.serviceAt(service.name, dotted(service.time)),
                    tone: serviceLook(service.name).tint,
                    value: service.attendance,
                    shown: String(service.attendance),
                    note: `${Math.round((service.attendance / attendance) * 100)}%`,
                  })),
                  columns: [],
                  rows: [],
                }}
              />
            </section>
          )}
          <KidList kids={kids} />
          <Through date={through} />
        </>
      )}
    </Frame>
  )
}
