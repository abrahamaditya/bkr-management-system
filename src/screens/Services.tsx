import { ChevronRight, Lock, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded, ScopePicker } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { Puppet } from '../components/Puppet'
import { LongList } from '../components/LongList'
import { Rows } from '../components/rows'
import { serviceLook } from '../components/serviceLook'
import { AddLink, QUIET } from '../components/ui'
import { POPS, TINTS } from '../config/menu'
import type { Service } from '../data/api'
import { useData, useNextYear, useNow, useServices } from '../data/provider'
import { useReportRows } from '../data/service-report'
import { serviceStatus } from '../domain/attendance'
import { reportStatusOf, SERVICE_SORTS, serviceFields, withStatus, type TimedService } from '../domain/lists'
import { dotted, formatLongDate, formatMediumDate } from '../domain/time'
import { lowerFirst, monthTitle, text } from '../text/id'
import { ServicePage } from './ServicePage'
import { StatusText } from './ServiceReport'

const copy = text.services

export function Services() {
  const { scope } = useData()
  const query = useServices(scope)
  const nextYear = useNextYear(scope)
  return (
    <ServicePage title={copy.title} actions={<><ScopePicker /><AddLink to="/kegiatan/baru" label={copy.add} /></>}>
      <Loaded query={query}>
        {(services) =>
          services.length + nextYear.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <KidTrio className="w-52" />
              <p className="mt-4 text-lg font-bold text-muted">{copy.empty(text.scope.name(scope))}</p>
            </div>
          ) : (
            <List services={services} nextYear={nextYear} />
          )
        }
      </Loaded>
    </ServicePage>
  )
}

const matchesName = (service: TimedService, query: string) => service.name.toLowerCase().includes(query.toLowerCase())
const groupBy = (services: TimedService[], of: (service: TimedService) => string) => {
  const groups = new Map<string, TimedService[]>()
  for (const service of services) groups.set(of(service), [...(groups.get(of(service)) ?? []), service])
  return [...groups]
}

function List({ services: inScope, nextYear }: { services: Service[]; nextYear: Service[] }) {
  const now = useNow()
  const { scope, today } = useData()
  const isAdmin = useSession().role === 'superadmin'
  const services = useMemo(() => (nextYear.length > 0 ? [...inScope, ...nextYear] : inScope), [inScope, nextYear])
  const reports = useReportRows(scope, isAdmin).data
  // Jam bergerak setiap 10 detik, sedangkan statusnya jarang berubah. Daftarnya hanya dihitung ulang kalau ada yang berubah.
  const statuses = services.map((service) => serviceStatus(service, now)).join()
  const items = useMemo(() => withStatus(services, now, isAdmin ? reports : undefined), [services, statuses, reports, isAdmin])
  const fields = useMemo(() => serviceFields(items), [items])
  const tools = useList(items, { fields, sorts: SERVICE_SORTS, match: matchesName })
  const { shown, sort } = tools
  const byDate = sort === 'terbaru' || sort === 'terlama'
  // Yang akan datang bisa sebulan penuh. Di urutan biasa, tanggal terdekat di atas dan sisanya dibuka sendiri.
  const split = sort === 'terbaru'
  const coming = useMemo(() => (split ? groupBy(shown.filter((service) => service.date > today), (service) => service.date).reverse() : []), [split, shown, today])
  // Hari ini tetap paling atas, di atas yang berikutnya.
  const ahead = coming.length > 0
  const onToday = useMemo(() => (ahead ? shown.filter((service) => service.date === today) : []), [ahead, shown, today])
  const months = useMemo(
    () => (byDate ? groupBy(ahead ? shown.filter((service) => service.date < today) : shown, (service) => service.date.slice(0, 7)) : []),
    [byDate, ahead, shown, today],
  )
  return (
    <Searched query={tools.search}>
      <ListBar tools={tools} count={copy.count} search={copy.searchLabel} quick="status" />
      <ListCount tools={tools} count={copy.count} />
      {shown.length === 0 ? (
        <NoMatch tools={tools}>{copy.noMatch}</NoMatch>
      ) : byDate ? (
        <div className="mt-3 space-y-14">
          {onToday.length > 0 && (
            <section aria-label={copy.today}>
              <h2 className="mb-5 text-2xl leading-tight">{copy.today}</h2>
              <ol><Day date={today} services={onToday} titled /></ol>
            </section>
          )}
          {ahead && <Coming key={String(tools.active > 0 || tools.search !== '')} dates={coming} all={tools.active > 0 || tools.search !== ''} />}
          <LongList items={months} step={2} edge="div">{([month, inMonth]) => (
            <section key={month} aria-label={monthTitle(month)}>
              <h2 className="mb-5 text-2xl leading-tight">{monthTitle(month)}</h2>
              <ol className="grid gap-9">
                {groupBy(inMonth, (service) => service.date).map(([date, onDate]) => <Day key={date} date={date} services={onDate} />)}
              </ol>
            </section>
          )}</LongList>
        </div>
      ) : (
        <Rows><LongList items={shown}>{(service) => <Row key={service.id} service={service} />}</LongList></Rows>
      )}
    </Searched>
  )
}

function Coming({ dates, all }: { dates: [string, TimedService[]][]; all: boolean }) {
  const [open, setOpen] = useState(all)
  const rest = dates.slice(1).reduce((sum, [, services]) => sum + services.length, 0)
  return (
    <section aria-label={copy.next}>
      <h2 className="mb-5 text-2xl leading-tight">{copy.next}</h2>
      <ol className="grid gap-9">
        {(open ? dates : dates.slice(0, 1)).map(([date, services]) => <Day key={date} date={date} services={services} />)}
      </ol>
      {!open && rest > 0 && <button type="button" onClick={() => setOpen(true)} className={`${QUIET} mt-5`}>{copy.showNext(rest)}</button>}
    </section>
  )
}

/** Satu tanggal: tanggalnya di atas, lalu satu kotak berwarna untuk setiap kegiatan. */
function Day({ date, services, titled = false }: { date: string; services: TimedService[]; /** Judul di atasnya sudah menyebut Hari Ini. */ titled?: boolean }) {
  const { today } = useData()
  return (
    <li className="[contain-intrinsic-size:auto_14rem] [content-visibility:auto]">
      <h3 className="mb-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-lg leading-tight">
        {formatLongDate(date)}
        {date === today && !titled && <span className="rounded-full bg-track px-3 py-0.5 text-sm font-bold">{copy.today}</span>}
      </h3>
      <ul className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {services.map((service) => <Tile key={service.id} service={service} />)}
      </ul>
    </li>
  )
}

/** Yang absennya sedang dibuka berwarna lebih kuat. */
function Tile({ service }: { service: TimedService }) {
  const look = serviceLook(service.name)
  const { status } = service
  const merged = Boolean(service.mergedInto)
  const live = status === 'live' && !merged
  const report = reportStatusOf(service)
  return (
    <li className="relative flex flex-col rounded-[1.75rem]" style={{ background: live ? POPS[look.tint] : TINTS[look.tint][0] }}>
      <Link to={`/absen/${service.id}`} className={`flex min-h-42 flex-1 flex-col rounded-[1.75rem] p-4 sm:min-h-38 ${report ? 'pb-3' : ''}`}>
        <Puppet {...look} mood={status === 'ended' || merged ? 'happy' : 'open'} place="tile" className={report ? 'puppet-behind' : ''} />
        <span className="font-display text-lg leading-tight font-bold tabular-nums">{dotted(service.time)}</span>
        <span className="mt-0.5 row-title text-balance"><Highlight>{service.name}</Highlight></span>
        {live && <Live />}
        {status === 'upcoming' && !merged ? <span className="text-[0.95rem] leading-snug text-muted">{copy.status.upcoming}</span> : <span className="mt-auto pt-3 pr-13.5 sm:pr-20"><Present service={service} /></span>}
      </Link>
      {report && (
        <ReportLink
          service={service}
          status={report}
          mark={17}
          arrow
          className="relative mx-2 mb-2 min-h-11 gap-1 rounded-[1.25rem] bg-field py-1.5 pr-1.5 pl-2.5 hover:bg-canvas *:first:text-sm max-sm:*:first:text-[0.8125rem] tracking-[-0.005em] max-[339px]:mx-1 max-[339px]:mb-1 max-[339px]:pl-2"
        />
      )}
      <span className="absolute top-1 right-1"><EditLink service={service} /></span>
    </li>
  )
}

/** Angka hadirnya yang paling dicari, jadi paling besar. KG-11 & KG-13: yang tidak ada catatannya atau digabung tidak ditulis nol. */
const Present = ({ service, row = false }: { service: Service; row?: boolean }) =>
  service.mergedInto || (service.incomplete && service.present === 0) ? (
    <span className={`block leading-snug font-bold text-muted ${row ? 'text-sm' : 'text-[0.95rem]'}`}>{text.today.attended(service)}</span>
  ) : (
    <>
      <span className={`block font-display leading-none font-bold tabular-nums ${row ? 'text-2xl' : 'text-[2rem]'}`}>{service.present}</span>{' '}
      <span className={`block leading-tight font-bold ${row || service.incomplete ? 'text-[0.8125rem]' : 'text-sm max-[379px]:text-[0.8125rem]'} ${row ? 'sm:text-sm' : 'sm:text-[0.95rem]'}`}>{text.today.attendedUnit(service.incomplete)}</span>
    </>
  )

const Live = () => (
  <span className="inline-flex items-center gap-1.5 text-[0.95rem] leading-snug font-bold text-success max-[339px]:text-[0.8125rem]">
    <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-success" />
    {copy.status.live}
  </span>
)

const EditLink = ({ service }: { service: TimedService }) =>
  service.locked ? (
    <span className="inline-flex size-11 items-center justify-center text-muted" title={copy.locked}>
      <Lock size={16} strokeWidth={2.8} aria-label={copy.locked} />
    </span>
  ) : (
    <Link to={`/kegiatan/${service.id}/ubah`} aria-label={copy.editFor(service.name)} className="inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-ink/10">
      <Pencil size={16} strokeWidth={2.6} aria-hidden="true" />
    </Link>
  )

/** Dipakai kalau urutannya bukan tanggal, jadi tanggalnya ikut ditulis. */
function Row({ service }: { service: TimedService }) {
  const { status } = service
  const merged = Boolean(service.mergedInto)
  const report = reportStatusOf(service)
  return (
    <li className="py-1.5">
      <div className="flex items-center gap-1">
        <Link to={`/absen/${service.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-3xl sm:gap-3.5 hover:bg-tile">
          <Puppet {...serviceLook(service.name)} place="box" className="size-12" />
          <span className="min-w-0 flex-1">
            <span className="block row-title"><Highlight>{service.name}</Highlight></span>
            <span className="block text-sm leading-snug text-muted sm:text-[0.95rem]">
              {formatMediumDate(service.date)}, {dotted(service.time)}{status === 'upcoming' && !merged && `, ${lowerFirst(copy.status.upcoming)}`}
            </span>
            {status === 'live' && !merged && <Live />}
          </span>{' '}
          {(status !== 'upcoming' || merged) && <span className={`${merged ? 'max-w-40' : 'max-w-24'} shrink-0 text-right`}><Present service={service} row /></span>}
        </Link>
        <EditLink service={service} />
      </div>
      {report && <ReportLink service={service} status={report} className="-mt-2 min-h-10 pl-15 sm:pl-15.5" />}
    </li>
  )
}

/** LI-14: yang belum dilengkapi langsung terlihat dari daftarnya. */
const ReportLink = ({ service, status, mark, arrow = false, className }: { service: TimedService; status: NonNullable<ReturnType<typeof reportStatusOf>>; mark?: number; arrow?: boolean; className: string }) => (
  <Link
    to={`/kegiatan/${service.id}/laporan`}
    aria-label={text.serviceReport.openFor(text.serviceReport.rowStatus[status], `${service.name}, ${formatMediumDate(service.date)}`)}
    className={`flex items-center ${className}`}
  >
    <StatusText status={status} mark={mark}>{text.serviceReport.rowStatus[status]}</StatusText>
    {arrow && <ChevronRight size={16} strokeWidth={3} aria-hidden="true" className="ml-auto shrink-0 text-muted max-sm:hidden" />}
  </Link>
)
