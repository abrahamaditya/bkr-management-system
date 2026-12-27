import { ChevronRight, History, ListChecks } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Chart } from '../components/charts'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { BackButton } from '../components/form'
import { KidContact, lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { Avatar, Chip, keyStyle } from '../components/ui'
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
  <Link to="/penggembalaan/riwayat" aria-label={copy.history.title} className="key px-3 text-[0.9375rem] whitespace-nowrap sm:px-4 sm:text-base" style={keyStyle('plain')}>
    <History size={20} strokeWidth={2.8} aria-hidden="true" className="max-sm:hidden" />
    <span className="sm:hidden">{copy.history.short}</span>
    <span className="max-sm:hidden">{copy.history.title}</span>
  </Link>
)

export function Flock() {
  const { role } = useSession()
  const [params, setParams] = useSearchParams()
  const everyone = role === 'superadmin' && params.get('lihat') === EVERYONE
  return (
    <Page title={copy.title} width={everyone ? '6xl' : '3xl'} actions={everyone && HistoryLink}>
      {role === 'superadmin' && (
        <div role="group" aria-label={copy.views} className="mt-2 grid grid-cols-2 gap-2 sm:flex">
          <Chip active={!everyone} onClick={() => setParams({}, { replace: true })}>{copy.mine}</Chip>
          <Chip active={everyone} onClick={() => setParams({ lihat: EVERYONE }, { replace: true })}>{copy.everyone}</Chip>
        </div>
      )}
      {everyone ? <Everyone /> : <Mine />}
    </Page>
  )
}

/** GB-5: angkanya tidak mengikuti tahun yang sedang dipilih di layar lain. */
const Through = ({ date }: { date: string | null }) => <p className="mt-3 text-muted">{date ? copy.through(formatMediumDate(date)) : copy.notYet}</p>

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
            <Through date={through} />
            <KidList kids={kids} />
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
      <h2 className="text-xl">{copy.kids}</h2>
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{text.kids.empty}</NoMatch>}
      <ul className="grid gap-3">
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
      </ul>
    </section>
  )
}

const Everyone = () => <Loaded query={useFlockOverview()}>{(data) => <Overview data={data} />}</Loaded>

/** Di layar lebar, setiap kakak menjadi satu baris tabel supaya angkanya mudah dibandingkan. */
const TABLE = 'xl:grid xl:grid-cols-[minmax(0,1.5fr)_3rem_5.5rem_5.5rem_minmax(0,1.2fr)_6.5rem_5.5rem_1.5rem] xl:items-center xl:gap-3 xl:px-5'

function Overview({ data: { through, helpers, unassigned } }: { data: FlockOverview }) {
  const fields = useMemo(() => flockFields(helpers), [helpers])
  const tools = useList(helpers, { fields, sorts: FLOCK_SORTS, match: matchesSearch })
  const { shown } = tools
  const [busy, free] = [shown.filter((helper) => helper.kids > 0), shown.filter((helper) => helper.kids === 0)]
  const assigned = helpers.reduce((sum, helper) => sum + helper.kids, 0)
  return (
    <>
      <Through date={through} />
      <p className="font-bold">{copy.assigned(assigned, assigned + unassigned.length)}</p>
      {unassigned.length > 0 && (
        <details className="mt-3 rounded-2xl bg-warn-soft px-4 text-warn">
          <summary className="min-h-12 cursor-pointer content-center font-bold">{copy.unassigned(unassigned.length)}</summary>
          <p className="pb-2">{copy.unassignedBody}</p>
          <ul className="flex flex-wrap gap-2 pb-4">
            <LongList items={unassigned}>{(kid) => (
              <li key={kid.id}>
                <Link to={`/anak/${kid.id}`} className="inline-block min-h-11 content-center rounded-3xl bg-surface px-4 font-bold text-ink">{kid.name}</Link>
              </li>
            )}</LongList>
          </ul>
        </details>
      )}
      <div className="mt-4"><ListBar tools={tools} count={text.helpers.count} search={text.helpers.searchLabel} /></div>
      <ListCount tools={tools} count={text.helpers.count} />
      {shown.length === 0 && <NoMatch tools={tools}>{helpers.length === 0 ? text.helpers.none : text.helpers.empty}</NoMatch>}
      {busy.length > 0 && (
        <section aria-label={copy.withKids(busy.length)} className="mt-5">
          <h2 className="mb-3 text-xl">{copy.withKids(busy.length)}</h2>
          <div aria-hidden="true" className={`hidden pb-2 text-sm leading-tight font-bold text-muted ${TABLE}`}>
            {Object.values(copy.columns).map((label) => <span key={label}>{label}</span>)}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 xl:gap-2">
            {busy.map((helper) => <HelperRow key={helper.id} helper={helper} />)}
          </ul>
        </section>
      )}
      {free.length > 0 && (
        <section aria-label={copy.withoutKids(free.length)} className="mt-6">
          <h2 className="mb-3 text-xl">{copy.withoutKids(free.length)}</h2>
          <ul className="flex flex-wrap gap-2">
            {free.map((helper) => (
              <li key={helper.id}>
                <Link to={`/penggembalaan/${helper.id}`} className="inline-block min-h-11 content-center rounded-3xl border-2 border-line bg-surface px-4 font-bold hover:border-primary/50">
                  {helper.active ? helper.name : copy.inactive(helper.name)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

const Inactive = () => <span className="mt-1 inline-block rounded-full bg-line px-2.5 text-sm font-bold text-muted">{text.helpers.inactive}</span>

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
    <li>
      <Link to={`/penggembalaan/${helper.id}`} className={`card block h-full p-4 hover:border-primary/50 xl:py-3 ${TABLE}`}>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar id={helper.id} name={helper.name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-lg leading-tight font-extrabold">{helper.name}</span>
            <span aria-hidden="true" className="block leading-tight font-semibold text-muted xl:hidden">{text.kids.count(helper.kids)}</span>
            {!helper.active && <Inactive />}
          </span>
          <ChevronRight size={22} strokeWidth={3} className="shrink-0 text-muted xl:hidden" aria-hidden="true" />
        </span>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t-2 border-line pt-3 xl:contents">
          {cells.map(([label, value]) => (
            <div key={label} className={label === copy.columns.kids ? 'sr-only xl:not-sr-only' : label === copy.columns.favorite ? 'order-last col-span-2 xl:order-none xl:col-span-1' : ''}>
              <dt className="text-sm leading-tight text-muted xl:sr-only">{label}</dt>
              <dd className="leading-snug font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <ChevronRight size={22} strokeWidth={3} className="hidden text-muted xl:block" aria-hidden="true" />
      </Link>
    </li>
  )
}

export function HelperFlockScreen() {
  const { helperId = '' } = useParams()
  return <Loaded query={useHelperFlock(helperId)}>{(data) => (data ? <Detail data={data} /> : <MissingHelper />)}</Loaded>
}

function Detail({ data: { through, helper, kids } }: { data: HelperFlock }) {
  const { attendance, perDay, percent } = flockSummary(helper)
  const stats: [string, string][] = [
    [copy.ageLong(helper.aged, helper.kids), helper.averageAge === null ? copy.unknown : copy.years(oneDecimal(helper.averageAge))],
    [copy.columns.time, helper.averageTime === null ? copy.unknown : dotted(helper.averageTime)],
    [copy.perDayLong, perDay === null ? copy.unknown : copy.times(oneDecimal(perDay))],
    [percent === null ? copy.columns.attendance : copy.attendanceLong(helper.present, helper.possible), percent === null ? copy.unknown : `${oneDecimal(percent)}%`],
  ]
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[env(safe-area-inset-top)] lg:px-8 lg:pt-6">
      <header className="flex items-center gap-2 py-3">
        <BackButton fallback={`/penggembalaan?lihat=${EVERYONE}`} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight lg:text-3xl">{helper.name}</h1>
          {!helper.active && <Inactive />}
        </div>
      </header>
      <Link to={`/penggembalaan/${helper.id}/atur`} className="key mt-3 w-full sm:w-auto" style={keyStyle('primary')}>
        <ListChecks size={22} strokeWidth={2.8} aria-hidden="true" />
        {copy.assign}
      </Link>
      {kids.length === 0 ? (
        <Empty title={copy.noneFor(helper.name)}>{null}</Empty>
      ) : (
        <>
          <Through date={through} />
          <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="card flex flex-col-reverse justify-end px-4 py-3">
                <dt className="leading-tight font-semibold text-muted">{label}</dt>
                <dd className="font-display text-3xl leading-tight font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {attendance > 0 && (
            <section aria-label={copy.services} className="card mt-4 p-5">
              <h2 className="text-xl leading-tight">{copy.services}</h2>
              <p className="mt-1 mb-4 text-muted">{copy.servicesBody(attendance)}</p>
              <Chart
                section={{
                  title: copy.services,
                  kind: 'bars',
                  marks: helper.services.map((service) => ({
                    label: text.roster.serviceAt(service.name, dotted(service.time)),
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
        </>
      )}
    </div>
  )
}
