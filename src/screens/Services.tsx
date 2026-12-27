import { CalendarDays, ChevronRight, Church, Flame, Languages, Lock, Pencil, Sun, Sunset, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded, ScopePicker } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { AddLink, TintedIcon } from '../components/ui'
import { TINTS, type Tint } from '../config/menu'
import type { Service } from '../data/api'
import { useData, useNow, useServices } from '../data/provider'
import { useReportRows } from '../data/service-report'
import { serviceStatus } from '../domain/attendance'
import { reportStatusOf, SERVICE_SORTS, serviceFields, withStatus, type TimedService } from '../domain/lists'
import { dotted, formatLongDate, formatMediumDate } from '../domain/time'
import { monthTitle, text } from '../text/id'
import { statusLook } from './ServiceReport'

const copy = text.services

export function Services() {
  const { scope } = useData()
  const query = useServices(scope)
  return (
    <Page title={copy.title} actions={<><ScopePicker /><AddLink to="/kegiatan/baru" label={copy.add} /></>}>
      <Loaded query={query}>
        {(services) =>
          services.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <KidTrio className="w-52" />
              <p className="mt-4 text-lg font-bold text-muted">{copy.empty(text.scope.name(scope))}</p>
            </div>
          ) : (
            <List services={services} />
          )
        }
      </Loaded>
    </Page>
  )
}

const matchesName = (service: TimedService, query: string) => service.name.toLowerCase().includes(query.toLowerCase())
/** Satu warna dan gambar untuk setiap jenis, supaya mudah dibedakan sekilas. */
function lookOf(name: string): { icon: LucideIcon; tint: Tint } {
  if (/english/i.test(name)) return { icon: Languages, tint: 'cyan' }
  if (/menara doa/i.test(name)) return { icon: Flame, tint: 'purple' }
  if (/sore/i.test(name)) return { icon: Sunset, tint: 'pink' }
  if (/pagi/i.test(name)) return { icon: Sun, tint: 'amber' }
  if (/ibadah/i.test(name)) return { icon: Church, tint: 'blue' }
  return { icon: CalendarDays, tint: 'green' }
}
const mean = (services: TimedService[]) => {
  const ended = services.filter((service) => service.status === 'ended')
  return ended.length > 0 ? Math.round((ended.reduce((sum, service) => sum + service.present, 0) / ended.length) * 10) / 10 : null
}
const groupBy = (services: TimedService[], of: (service: TimedService) => string) => {
  const groups = new Map<string, TimedService[]>()
  for (const service of services) groups.set(of(service), [...(groups.get(of(service)) ?? []), service])
  return [...groups]
}

function List({ services }: { services: Service[] }) {
  const now = useNow()
  const { scope } = useData()
  const reports = useReportRows(scope).data
  // Jam bergerak setiap 10 detik, sedangkan statusnya jarang berubah. Daftarnya hanya dihitung ulang kalau ada yang berubah.
  const statuses = services.map((service) => serviceStatus(service, now)).join()
  const items = useMemo(() => withStatus(services, now, reports), [services, statuses, reports])
  const fields = useMemo(() => serviceFields(items), [items])
  const tools = useList(items, { fields, sorts: SERVICE_SORTS, match: matchesName })
  const { shown, sort } = tools
  // Panjang batang dibandingkan dengan yang paling ramai di seluruh rentang, jadi tidak berubah waktu difilter.
  const most = Math.max(1, ...items.map((service) => service.present))
  const byDate = sort === 'terbaru' || sort === 'terlama'
  const months = useMemo(() => (byDate ? groupBy(shown, (service) => service.date.slice(0, 7)) : []), [byDate, shown])
  return (
    <>
      <ListBar tools={tools} count={copy.count} search={copy.searchLabel} quick="status" />
      <Summary services={shown} />
      <ListCount tools={tools} count={copy.count} />
      {shown.length === 0 ? (
        <NoMatch tools={tools}>{copy.noMatch}</NoMatch>
      ) : byDate ? (
        <div className="space-y-7">
          <LongList items={months} step={2} edge="div">{([month, inMonth]) => (
            <section key={month} aria-label={monthTitle(month)}>
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="text-xl leading-tight">{monthTitle(month)}</h2>
                <p className="font-bold text-muted">{copy.monthCount(inMonth.length, mean(inMonth))}</p>
              </div>
              <ol className="grid gap-3 lg:grid-cols-2 lg:items-start">
                {groupBy(inMonth, (service) => service.date).map(([date, onDate]) => <Day key={date} date={date} services={onDate} most={most} />)}
              </ol>
            </section>
          )}</LongList>
        </div>
      ) : (
        <ol className="card divide-y-2 divide-line overflow-hidden">
          <LongList items={shown}>{(service) => <Row key={service.id} service={service} most={most} dated />}</LongList>
        </ol>
      )}
    </>
  )
}


function Summary({ services }: { services: TimedService[] }) {
  const ended = services.filter((service) => service.status === 'ended')
  const average = mean(services)
  if (average === null) return null
  const stats: [string, string][] = [
    [copy.stats.ended, String(ended.length)],
    [copy.stats.average, average.toLocaleString('id-ID')],
    [copy.stats.most, String(Math.max(...ended.map((service) => service.present)))],
  ]
  return (
    <dl aria-label={copy.summary} className="card mt-3 grid grid-cols-3 divide-x-2 divide-line py-3">
      {stats.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end px-3 text-center sm:px-5">
          <dt className="text-sm leading-tight font-semibold text-muted sm:text-base">{label}</dt>
          <dd className="font-display text-2xl leading-tight font-bold tabular-nums sm:text-3xl">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Satu tanggal: tanggalnya di kiri seperti sobekan kalender, kegiatannya di kanan. */
function Day({ date, services, most }: { date: string; services: TimedService[]; most: number }) {
  const { today } = useData()
  const isToday = date === today
  const long = formatLongDate(date)
  return (
    <li className={`card overflow-hidden [contain-intrinsic-size:auto_9rem] [content-visibility:auto] ${isToday ? 'border-primary' : ''}`}>
      <div className="flex">
        <h3 className={`flex w-18 shrink-0 flex-col items-center gap-0.5 border-r-2 pt-3.5 text-center ${isToday ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-canvas'}`}>
          <span className="sr-only">{isToday ? `${copy.today}, ${long}` : long}</span>
          <span aria-hidden="true" className={`text-sm font-bold ${isToday ? '' : 'text-muted'}`}>{long.split(',')[0]}</span>
          <span aria-hidden="true" className="font-display text-3xl leading-none font-extrabold">{Number(date.slice(8))}</span>
          {isToday && <span aria-hidden="true" className="mt-1 text-xs leading-tight font-bold">{copy.today}</span>}
        </h3>
        <ul className="min-w-0 flex-1 divide-y-2 divide-line">
          {services.map((service) => <Row key={service.id} service={service} most={most} />)}
        </ul>
      </div>
    </li>
  )
}

function Row({ service, most, dated = false }: { service: TimedService; most: number; dated?: boolean }) {
  const { icon, tint } = lookOf(service.name)
  const { status } = service
  const report = reportStatusOf(service)
  return (
    <li>
      <div className="flex items-center gap-1 pr-1.5 hover:bg-canvas">
        <Link to={`/absen/${service.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3">
          <TintedIcon icon={icon} tint={tint} size={42} />
          <span className="min-w-0 flex-1">
            <span className="block text-lg leading-tight font-extrabold">{service.name}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 leading-tight font-bold text-muted">
              <span className="tabular-nums">{dated && `${formatMediumDate(service.date)}, `}{dotted(service.time)}</span>
              {status === 'live' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-sm text-success">
                  <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-success" />
                  {copy.status.live}
                </span>
              )}
              {status === 'upcoming' && <span className="rounded-full bg-line px-2.5 py-0.5 text-sm">{copy.status.upcoming}</span>}
            </span>
            {status !== 'upcoming' && (
              <span className="mt-1.5 flex items-center gap-2.5">
                <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full" style={{ width: `${(service.present / most) * 100}%`, background: TINTS[tint][1] }} />
                </span>
                <span className="min-w-22 shrink-0 text-right text-sm font-extrabold tabular-nums">{text.today.present(service.present)}</span>
              </span>
            )}
          </span>
        </Link>
        {service.locked ? (
          <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted" title={copy.locked}>
            <Lock size={20} strokeWidth={2.8} aria-label={copy.locked} />
          </span>
        ) : (
          <Link to={`/kegiatan/${service.id}/ubah`} aria-label={copy.editFor(service.name)} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60">
            <Pencil size={20} strokeWidth={2.8} aria-hidden="true" />
          </Link>
        )}
      </div>
      {report && <ReportLink service={service} status={report} />}
    </li>
  )
}

/** LI-14: yang belum dilengkapi langsung terlihat dari daftarnya. */
function ReportLink({ service, status }: { service: TimedService; status: NonNullable<ReturnType<typeof reportStatusOf>> }) {
  const { icon: Icon, className } = statusLook(status)
  const label = text.serviceReport.rowStatus[status]
  return (
    <Link to={`/kegiatan/${service.id}/laporan`} aria-label={text.serviceReport.openFor(label, `${service.name}, ${formatMediumDate(service.date)}`)} className="flex min-h-11 items-center px-3 pb-2">
      <span className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 leading-tight font-bold ${className}`}>
        <Icon size={18} strokeWidth={2.8} aria-hidden="true" className="shrink-0" />
        <span className="flex-1">{label}</span>
        <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="shrink-0" />
      </span>
    </Link>
  )
}
