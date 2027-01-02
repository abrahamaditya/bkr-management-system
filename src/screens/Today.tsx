import { CalendarPlus, Check, ChevronDown, ChevronRight, Clock, UserRoundPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded } from '../components/data'
import { DayFact } from '../components/DayFact'
import { Duties } from '../components/Duties'
import { Felt, type FeltName } from '../components/Felt'
import { Frame, TITLE } from '../components/Frame'
import { Puppet } from '../components/Puppet'
import { RowArrow } from '../components/rows'
import { serviceLook } from '../components/serviceLook'
import { Shirt } from '../components/Shirt'
import { Avatar, keyStyle } from '../components/ui'
import { branch } from '../config/current'
import { MENU, POPS, TINTS } from '../config/menu'
import type { Service } from '../data/api'
import { useData, useNextYear, useNow, useServices, useToday } from '../data/provider'
import { useMyRoster, useRoster } from '../data/roster'
import { useReportAlerts } from '../data/service-report'
import { attendanceWindow, serviceStatus, type ServiceStatus } from '../domain/attendance'
import { addDays } from '../domain/calendar'
import { formatClock, formatLongDate, formatShortDate, toInstant } from '../domain/time'
import { monthTitle, text } from '../text/id'
import { awayText } from './MyRoster'
import { statusLook } from './ServiceReport'

interface Shortcut {
  to: string
  label: string
  felt: FeltName
}
const ADD_KID: Shortcut = { to: '/anak/baru', label: text.kidForm.addTitle, felt: 'kid-plus' }
const ADD_SERVICE: Shortcut = { to: '/kegiatan/baru', label: text.serviceForm.addTitle, felt: 'calendar-plus' }
/** Yang paling sering dicari di hari Minggu dan tidak ada di bawah layar HP. */
const SHORTCUTS: Shortcut[] = branch.features.shepherding
  ? [ADD_KID, MENU.roster, MENU.report]
  : [ADD_KID, ADD_SERVICE, MENU.ranking, MENU.report]

/** Jadwal hari ini di urutan pertama. Yang absennya sedang dibuka tampil sebagai kartu besar. */
export function Today() {
  const { today, pendingAccounts } = useData()
  const { name, role } = useSession()
  const query = useToday()
  return (
    <Frame
      head={
        <header className="flex min-h-13 items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-sm leading-snug font-semibold text-muted">{formatLongDate(today)}</p>
            <h1 className={TITLE}>{text.today.greeting(name)}</h1>
          </div>
          <Link to="/menu" aria-label={text.account.label} className="rounded-full lg:hidden">
            <Avatar id={name} name={name} size={46} />
          </Link>
          <Link to="/anak/baru" className="key hidden lg:inline-flex" style={keyStyle('plain')}>
            <UserRoundPlus size={22} strokeWidth={2.8} aria-hidden="true" />
            {text.kids.add}
          </Link>
        </header>
      }
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-12">
        <Loaded query={query}>
          {(data) => (data.services.length > 0 ? <Schedule services={data.services} unique={data.uniqueKids} /> : <FreeDay />)}
        </Loaded>
        <div className="grid gap-8">
          {branch.features.serviceSchedule && <NextDuty />}
          {/* Di laptop menunya sudah ada di samping, jadi pintasannya hanya di HP. */}
          <nav aria-label={text.today.shortcuts} className="lg:hidden">
            {(() => {
              const shortcuts = role === 'superadmin' ? SHORTCUTS : SHORTCUTS.filter(({ to }) => to !== MENU.report.to)
              const cols = shortcuts.length === 2 ? 'grid-cols-2' : shortcuts.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
              return (
                <ul className={`grid gap-2.5 ${cols}`}>
                  {shortcuts.map(({ to, label, felt }) => (
                    <li key={to}>
                      <Link to={to} className="flex flex-col items-center gap-2 text-center">
                        <span className="flex aspect-square w-full max-w-24 items-center justify-center rounded-3xl bg-field shadow-[inset_0_0_0_2px_var(--outline),0_4px_0_var(--outline)]">
                          <Felt name={felt} className="size-[68%]" />
                        </span>
                        <span className="text-[0.84rem] leading-tight font-bold text-balance min-[360px]:text-[0.95rem]">{label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )
            })()}
          </nav>
          {branch.features.serviceSchedule && role === 'superadmin' && <UnmadeRoster />}
          {pendingAccounts > 0 && (
            <Link to="/akun" className="flex min-h-15 items-center gap-3 rounded-[1.75rem] bg-warn-soft px-5 py-2 leading-snug font-bold">
              <Felt name={MENU.accounts.felt} className="size-9" />
              <span className="flex-1">{text.accounts.notice(pendingAccounts)}</span>
              <RowArrow />
            </Link>
          )}
          {branch.features.serviceReport && role === 'superadmin' && <ReportAlerts />}
        </div>
      </div>
    </Frame>
  )
}

/** JD-12: tanpa jadwal, kegiatan minggu depan tidak ikut dibuat. */
function UnmadeRoster() {
  const { today } = useData()
  const month = addDays(today, 7).slice(0, 7)
  if (useRoster(month).data?.made !== false) return null
  return (
    <Link to={`/jadwal?bulan=${month}`} className="flex min-h-15 items-center gap-3 rounded-[1.75rem] bg-warn-soft px-5 py-2 leading-snug font-bold">
      <Felt name={MENU.roster.felt} className="size-9" />
      <span className="flex-1">{text.roster.soon(monthTitle(month))}</span>
      <RowArrow />
    </Link>
  )
}

/** LI-14: laporan yang absennya sudah ditutup dan belum selesai, untuk pengurusnya dan superadmin. */
const FIRST_ALERTS = 3
function ReportAlerts() {
  const [all, setAll] = useState(false)
  // Yang terbaru di atas, karena catatannya masih mudah dicari.
  const alerts = [...(useReportAlerts().data ?? [])].reverse()
  if (alerts.length === 0) return null
  return (
    <section aria-label={text.serviceReport.alerts} className="card overflow-hidden">
      <h2 className="px-5 pt-5 pb-2 text-xl leading-tight">{text.serviceReport.alerts}</h2>
      <ul className="divide-y divide-line">
        {(all ? alerts : alerts.slice(0, FIRST_ALERTS)).map((alert) => {
          const { icon: Icon, className } = statusLook(alert.status)
          return (
            <li key={alert.serviceId}>
              <Link to={`/kegiatan/${alert.serviceId}/laporan`} className="flex min-h-16 items-center gap-3.5 px-5 py-3 leading-snug hover:bg-canvas">
                <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full ${className}`}><Icon size={18} strokeWidth={2.6} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{text.serviceReport.alertLine(alert.name, formatShortDate(alert.date))}</span>
                  <span className="block text-[0.95rem] text-muted">{text.serviceReport.status[alert.status]}</span>
                </span>
                <RowArrow />
              </Link>
            </li>
          )
        })}
      </ul>
      {!all && alerts.length > FIRST_ALERTS && (
        <button type="button" onClick={() => setAll(true)} className="min-h-14 w-full border-t border-line px-5 text-left font-bold text-primary">{text.serviceReport.allAlerts(alerts.length)}</button>
      )}
    </section>
  )
}

/** Tugas terdekat Kakak yang membuka aplikasi. Kalau tidak ada, tidak ada yang ditampilkan. */
function NextDuty() {
  const { today } = useData()
  const now = useNow()
  // Ibadah yang absennya sudah ditutup tidak lagi dihitung sebagai tugas berikutnya.
  const day = useMyRoster()
    .data?.days.map((item) => ({ ...item, tasks: item.tasks.filter((task) => serviceStatus({ date: item.day, time: task.time }, now) !== 'ended') }))
    .find((item) => item.tasks.length > 0)
  if (!day) return null
  return (
    <section aria-label={text.today.duty} className="card relative p-5">
      <div className="flex items-center gap-4">
        <CalendarPage day={day.day} />
        <div className="min-w-0">
          <h2 className="text-xl leading-tight">{text.today.duty}</h2>
          <p className="mt-1 font-display text-lg leading-tight font-bold text-primary">{awayText(today, day.day)}</p>
        </div>
      </div>
      {day.leave && <p className="mt-5 leading-snug font-bold text-warn">{text.myRoster.leave}</p>}
      <div className="mt-5"><Duties tasks={day.tasks} heading="h3" /></div>
      {day.dressCode && (
        <dl className="mt-5 px-1">
          <DayFact icon={<Shirt dressCode={day.dressCode} className="size-10" />} label={text.roster.dressCode}>{day.dressCode}</DayFact>
        </dl>
      )}
      {/* Seluruh kartunya bisa ditekan. */}
      <Link to="/jadwal-saya" className="mt-4 -mb-1.5 flex min-h-11 items-center justify-between px-1 font-bold text-primary after:absolute after:inset-0 after:rounded-[1.75rem]">
        {text.today.openDuty}
        <ChevronRight size={20} strokeWidth={3} aria-hidden="true" />
      </Link>
    </section>
  )
}

/** Tanggal sebagai selembar kalender. */
function CalendarPage({ day }: { day: string }) {
  const [weekday, date, month] = formatLongDate(day).replace(',', '').split(' ')
  return (
    <span className="w-20 shrink-0 overflow-hidden rounded-2xl bg-sheet text-center leading-tight">
      <span className="block py-1 text-[0.8rem] font-bold text-on-face" style={{ background: TINTS.pink[1] }}>{weekday} </span>
      <span className="block pt-1.5 font-display text-[1.9rem] leading-none font-extrabold">{date} </span>
      <span className="block pb-2 text-[0.8rem] font-semibold text-muted">{month}</span>
    </span>
  )
}

/** Hari tanpa kegiatan: yang ditampilkan adalah kegiatan terakhir dan yang berikutnya. */
function FreeDay() {
  const { today, currentScope } = useData()
  const ahead = useNextYear(currentScope)
  const services = [...(useServices(currentScope).data ?? []), ...ahead]
  const dates = services.map((service) => service.date)
  const next = dates.filter((date) => date > today).sort()[0]
  const last = dates.filter((date) => date < today).sort().at(-1)
  const onDate = (date: string) => services.filter((service) => service.date === date).sort((a, b) => a.time.localeCompare(b.time))
  return (
    <div className="grid gap-10">
      <div className="relative overflow-hidden rounded-[2rem] px-6 py-7" style={{ background: POPS.blue }}>
        <Puppet puppet="glasses" tint="cyan" mood="happy" place="free" />
        <h2 className="relative max-w-60 text-2xl leading-tight">{text.today.empty}</h2>
        <Link to="/kegiatan/baru" className="key relative mt-5 whitespace-nowrap" style={keyStyle('primary')}>
          <CalendarPlus size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.services.add}
        </Link>
      </div>
      {next && <DateList title={text.today.next(formatLongDate(next))} services={onDate(next)} status="upcoming" />}
      {last && <DateList title={text.today.last(formatLongDate(last))} services={onDate(last)} status="ended" />}
    </div>
  )
}

const DateList = ({ title, services, status }: { title: string; services: Service[]; status: QuietStatus }) => (
  <section aria-label={title}>
    <h2 className="mb-4 text-xl leading-tight">{title}</h2>
    <ul className="grid gap-3">
      {services.map((service) => <li key={service.id}><Quiet service={service} status={status} heading="h3" /></li>)}
    </ul>
  </section>
)

/** HI-2: yang absennya sedang dibuka paling atas dan satu-satunya yang berwarna, lalu yang belum mulai, lalu yang selesai. */
function Schedule({ services, unique }: { services: Service[]; unique: number }) {
  const now = useNow()
  const [endedShown, setEndedShown] = useState(false)
  const live = services.filter((service) => !service.mergedInto && serviceStatus(service, now) === 'live')
  const upcoming = services.filter((service) => !service.mergedInto && serviceStatus(service, now) === 'upcoming')
  const ended = services.filter((service) => Boolean(service.mergedInto) || serviceStatus(service, now) === 'ended')
  // Minggu sore ada banyak yang sudah selesai, jadi dilipat selama masih ada yang lain.
  const folded = ended.length > 1 && ended.length < services.length
  // Dua kartu besar berdampingan di laptop kalau dua ibadah dibuka bersamaan.
  const pair = live.length > 1
  return (
    <section aria-label={text.today.count(services.length)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line pb-4">
        <h2 className="text-xl leading-tight">{text.today.count(services.length)}</h2>
        <p className="rounded-full bg-track px-3.5 py-1 text-sm font-bold tabular-nums">{text.today.present(unique)}</p>
      </div>
      <div className="grid gap-8">
        {live.length > 0 && (
          <Group title={text.today.groups.live} mark={<span className="size-2.5 rounded-full bg-success" />}>
            {live.map((service) => (
              <li key={service.id} className={pair ? 'max-sm:col-span-full lg:max-xl:col-span-full' : 'col-span-full'}>
                <Live service={service} pair={pair} />
              </li>
            ))}
          </Group>
        )}
        {upcoming.length > 0 && (
          <Group title={text.today.groups.upcoming}>
            {upcoming.map((service) => <li key={service.id} className="col-span-full"><Quiet service={service} status="upcoming" /></li>)}
          </Group>
        )}
        {ended.length > 0 && (
          <Group title={folded ? null : text.today.groups.ended}>
            {folded && (
              <li className="col-span-full">
                <button type="button" aria-expanded={endedShown} onClick={() => setEndedShown(!endedShown)} className={`${ROW} bg-tile`}>
                  <span aria-hidden="true" className="mx-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"><Check strokeWidth={3.5} className="size-5" /></span>
                  <span className="min-w-0 flex-1 font-display text-lg leading-tight font-bold">{text.today.endedCount(ended.length)}</span>
                  <ChevronDown size={20} strokeWidth={3} aria-hidden="true" className={`mr-1 shrink-0 text-muted transition-transform ${endedShown ? 'rotate-180' : ''}`} />
                </button>
              </li>
            )}
            {(!folded || endedShown) && ended.map((service) => <li key={service.id} className="col-span-full"><Quiet service={service} status="ended" /></li>)}
          </Group>
        )}
      </div>
    </section>
  )
}

const Group = ({ title, mark, children }: { title: string | null; mark?: ReactNode; children: ReactNode }) => (
  <div>
    {title && <h3 className="mb-2.5 flex items-center gap-2 font-sans text-sm leading-tight font-bold tracking-wide text-muted uppercase">{mark}{title}</h3>}
    <ol className="grid gap-3 sm:grid-cols-2">{children}</ol>
  </div>
)

function Live({ service, pair }: { service: Service; pair: boolean }) {
  const look = serviceLook(service.name)
  return (
    <div className="relative h-full overflow-hidden rounded-[2rem] px-6 pt-5 pb-7 shadow-[inset_0_-6px_0_rgb(0_0_0/0.08)]" style={{ background: POPS[look.tint] }}>
      <Puppet {...look} place={pair ? 'pair' : 'card'} />
      <p className="font-display text-lg leading-tight font-bold tabular-nums">{formatClock(toInstant(service.date, service.time))}</p>
      <h4 className="font-display text-2xl leading-tight font-extrabold">{service.name}</h4>
      <p className="mt-2.5 leading-snug font-semibold">{text.today.present(service.present)}</p>
      <p className="mt-0.5 leading-snug">{text.today.closesAt(formatClock(attendanceWindow(service).closesAt))}</p>
      <Link to={`/absen/${service.id}`} className="key relative mt-5 min-w-36" style={keyStyle('primary')} aria-label={`${text.today.attend} ${service.name}`}>
        {text.today.attend}
      </Link>
    </div>
  )
}

const ROW = 'flex min-h-18 w-full items-center gap-3 overflow-hidden rounded-[1.75rem] py-2.5 pr-4 pl-3 text-left'
type QuietStatus = Exclude<ServiceStatus, 'live'>
/** Tanpa warna. Yang belum mulai bergaris putus-putus dan tidak bisa ditekan, yang selesai membuka daftar hadirnya. */
function Quiet({ service, status, heading: Heading = 'h4' }: { service: Service; status: QuietStatus; heading?: 'h3' | 'h4' }) {
  const ended = status === 'ended' || Boolean(service.mergedInto)
  const Mark = ended ? Check : Clock
  const about = (
    <>
      <span className="relative flex shrink-0 self-stretch">
        <Puppet {...serviceLook(service.name)} place="row" className="puppet-resting" />
        <span aria-hidden="true" className={`absolute -right-1 -bottom-0.5 inline-flex size-6 items-center justify-center rounded-full ${ended ? 'bg-success text-on-face' : 'bg-sheet text-muted'}`}>
          <Mark strokeWidth={ended ? 4 : 2.8} className={ended ? 'size-3.5' : 'size-4.5'} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <Heading className="font-display text-lg leading-tight font-bold text-balance">{service.name}</Heading>
        <p className="mt-0.5 text-[0.95rem] leading-snug text-muted">{ended ? text.today.attended(service) : text.today.opensAt(formatClock(attendanceWindow(service).opensAt))}</p>
      </div>
      <p className="font-display text-lg font-bold text-muted tabular-nums">{formatClock(toInstant(service.date, service.time))}</p>
    </>
  )
  if (!ended) return <div className={`${ROW} border-2 border-dashed border-line`}>{about}</div>
  return <Link to={`/absen/${service.id}`} className={`${ROW} bg-tile`}>{about}<RowArrow /></Link>
}
