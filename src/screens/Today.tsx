import { CalendarPlus, Check, ChevronDown, ChevronRight, Clock3, ScanLine, UserRoundCheck, UserRoundCog, UserRoundPlus, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { Scenery } from '../components/Art'
import { Loaded } from '../components/data'
import { Duties } from '../components/Duties'
import { keyStyle, TintedIcon } from '../components/ui'
import { branch } from '../config/current'
import { MENU, type Tint } from '../config/menu'
import type { Service } from '../data/api'
import { useData, useNow, useServices, useToday } from '../data/provider'
import { useMyRoster } from '../data/roster'
import { useReportAlerts } from '../data/service-report'
import { attendanceWindow, serviceStatus, type ServiceStatus } from '../domain/attendance'
import { dotted, formatClock, formatLongDate, formatShortDate, toInstant } from '../domain/time'
import { text } from '../text/id'
import { awayText } from './MyRoster'
import { statusLook } from './ServiceReport'

const RAIL = 116
const SWING = [44, 72, 58, 30]
const swing = (index: number) => SWING[index % SWING.length]!

interface Shortcut {
  to: string
  label: string
  icon: LucideIcon
  tint: Tint
}
const ADD_KID: Shortcut = { to: '/anak/baru', label: text.kidForm.addTitle, icon: UserRoundPlus, tint: 'blue' }
const ADD_SERVICE: Shortcut = { to: '/kegiatan/baru', label: text.serviceForm.addTitle, icon: CalendarPlus, tint: 'pink' }
/** Yang paling sering dicari di hari Minggu dan tidak ada di bawah layar HP. */
const SHORTCUTS: Shortcut[] = branch.features.shepherding
  ? [ADD_KID, { ...MENU.flock, label: text.flock.mine }, MENU.followUp, { ...MENU.roster, label: text.today.roster }]
  : [ADD_KID, ADD_SERVICE, MENU.ranking, MENU.report]

/** Jadwal digambar sebagai jalan setapak: yang sudah lewat, yang sedang buka, lalu yang berikutnya. */
export function Today() {
  const { today, pendingAccounts } = useData()
  const { name } = useSession()
  const query = useToday()
  return (
    <>
      <header className="relative overflow-hidden bg-sky">
        <Scenery className="absolute inset-x-0 bottom-0 h-30 w-full lg:h-full" />
        <div className="relative mx-auto flex min-h-38 max-w-5xl items-start gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:min-h-52 lg:px-8 lg:pt-8">
          <img src="/logo-bkr.webp" alt="" width={48} height={48} className="lg:hidden" />
          <div>
            <h1 className="text-2xl leading-tight lg:text-3xl">{text.today.greeting(name)}</h1>
            <p className="font-bold">{formatLongDate(today)}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-4 px-4 pt-3 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-8 lg:px-8 lg:pt-6">
        {/* Di laptop kolom ini pindah ke kanan. Menunya sudah ada di samping, jadi pintasannya hanya di HP. */}
        <div className="grid gap-3 lg:order-last lg:gap-4">
          {pendingAccounts > 0 && (
            <Link to="/akun" className="flex min-h-12 items-center gap-3 rounded-2xl bg-warn-soft px-4 py-1.5 leading-tight font-extrabold text-warn">
              <UserRoundCog size={24} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
              <span className="flex-1">{text.accounts.notice(pendingAccounts)}</span>
              <ChevronRight size={22} strokeWidth={3} aria-hidden="true" className="shrink-0" />
            </Link>
          )}
          {branch.features.serviceReport && <ReportAlerts />}
          <nav aria-label={text.today.shortcuts} className="lg:hidden">
            <ul className="grid grid-cols-4 gap-1">
              {SHORTCUTS.map(({ to, label, icon, tint }) => (
                <li key={to}>
                  <Link to={to} className="flex h-full flex-col items-center gap-1.5 rounded-2xl py-1 text-center">
                    <TintedIcon icon={icon} tint={tint} size={50} />
                    <span className="text-sm leading-tight font-bold">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {branch.features.serviceSchedule && <NextDuty />}
          <Link to="/anak/baru" className="key hidden w-full lg:flex" style={keyStyle('plain')}>
            <UserRoundPlus size={22} strokeWidth={2.8} aria-hidden="true" />
            {text.kids.add}
          </Link>
        </div>
        <Loaded query={query}>
          {(data) => (data.services.length > 0 ? <Schedule services={data.services} unique={data.uniqueKids} /> : <FreeDay />)}
        </Loaded>
      </div>
    </>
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
      <h2 className="px-4 pt-3 pb-1 text-lg leading-tight">{text.serviceReport.alerts}</h2>
      <ul className="divide-y-2 divide-line">
        {(all ? alerts : alerts.slice(0, FIRST_ALERTS)).map((alert) => {
          const { icon: Icon, className } = statusLook(alert.status)
          return (
            <li key={alert.serviceId}>
              <Link to={`/kegiatan/${alert.serviceId}/laporan`} className="flex min-h-13 items-center gap-3 px-4 py-2.5 leading-snug hover:bg-canvas">
                <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full ${className}`}><Icon size={20} strokeWidth={2.6} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">{text.serviceReport.alertLine(alert.name, formatShortDate(alert.date))}</span>
                  <span className="block text-muted">{text.serviceReport.status[alert.status]}{alert.note && `: ${alert.note}`}</span>
                </span>
                <ChevronRight size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />
              </Link>
            </li>
          )
        })}
      </ul>
      {!all && alerts.length > FIRST_ALERTS && (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 w-full border-t-2 border-line px-4 text-left font-bold text-primary">{text.serviceReport.allAlerts(alerts.length)}</button>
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
    <section aria-label={text.today.duty} className="card relative p-4 hover:border-primary/50">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg leading-tight">{text.today.duty}</h2>
          <p className="leading-snug font-bold text-muted">{formatLongDate(day.day)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-primary-soft px-3 py-1 text-sm font-bold text-primary">{awayText(today, day.day)}</span>
      </div>
      {day.leave && <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 leading-snug font-bold text-warn">{text.myRoster.leave}</p>}
      <div className="mt-3"><Duties tasks={day.tasks} heading="h3" /></div>
      {day.dressCode && <p className="mt-3 border-t-2 border-line pt-2.5 leading-snug"><span className="text-muted">{text.roster.dressCode}:</span> <span className="font-bold">{day.dressCode}</span></p>}
      {/* Seluruh kartunya bisa ditekan. */}
      <Link to="/jadwal-saya" className="mt-2 flex min-h-11 items-center gap-1 font-bold text-primary after:absolute after:inset-0 after:rounded-3xl">
        {text.today.openDuty}
        <ChevronRight size={20} strokeWidth={3} aria-hidden="true" />
      </Link>
    </section>
  )
}

/** Hari tanpa kegiatan: yang ditampilkan adalah kegiatan terakhir dan yang berikutnya. */
function FreeDay() {
  const { today, currentScope } = useData()
  const services = useServices(currentScope).data ?? []
  const dates = services.map((service) => service.date)
  const next = dates.filter((date) => date > today).sort()[0]
  const last = dates.filter((date) => date < today).sort().at(-1)
  const onDate = (date: string) => services.filter((service) => service.date === date).sort((a, b) => a.time.localeCompare(b.time))
  return (
    <div className="grid gap-5">
      <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <h2 className="min-w-52 flex-1 text-xl leading-tight">{text.today.empty}</h2>
        <Link to="/kegiatan/baru" className="key flex-1 text-base whitespace-nowrap ring-2 ring-line ring-inset sm:flex-none" style={keyStyle('plain')}>
          <CalendarPlus size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.services.add}
        </Link>
      </div>
      {next && <DateList title={text.today.next(formatLongDate(next))} services={onDate(next)} />}
      {last && <DateList title={text.today.last(formatLongDate(last))} services={onDate(last)} counted />}
    </div>
  )
}

const DateList = ({ title, services, counted = false }: { title: string; services: Service[]; counted?: boolean }) => (
  <section aria-label={title}>
    <h2 className="mb-2 text-lg leading-tight">{title}</h2>
    <ul className="card divide-y-2 divide-line overflow-hidden">
      {services.map((service) => (
        <li key={service.id}>
          <Link to={`/absen/${service.id}`} className="flex min-h-13 items-center gap-4 px-4 py-2">
            <span className="font-display font-bold tabular-nums">{dotted(service.time)}</span>
            <span className="min-w-0 flex-1 leading-tight font-extrabold">{service.name}</span>
            {counted && <span className="shrink-0 font-semibold text-muted">{text.kids.count(service.present)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  </section>
)

function Schedule({ services, unique }: { services: Service[]; unique: number }) {
  const now = useNow()
  const [endedShown, setEndedShown] = useState(false)
  const stops = services.map((service) => ({ service, status: serviceStatus(service, now) }))
  const ended = stops.filter((stop) => stop.status === 'ended')
  // Minggu sore ada banyak yang sudah selesai. Dilipat, supaya yang sedang buka tetap di atas.
  const folded = ended.length > 1 && ended.length < stops.length
  const path = folded ? [null, ...(endedShown ? ended : []), ...stops.filter((stop) => stop.status !== 'ended')] : stops
  const lastReached = path.findLastIndex((stop) => stop?.status !== 'upcoming')
  return (
    <section aria-label={text.today.count(stops.length)}>
      <h2 className="text-2xl leading-tight">{text.today.count(stops.length)}</h2>
      <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
        <strong className="text-lg font-extrabold text-primary">{text.today.present(unique)}</strong>
        {stops.reduce((sum, stop) => sum + stop.service.present, 0) > unique && text.today.countedOnce}
      </p>
      <ol>
        {path.map((stop, i) => (
          <li key={stop?.service.id ?? 'selesai'} className="flex min-h-24 items-stretch">
            <div className="relative shrink-0" style={{ width: RAIL }}>
              <Trail index={i} last={path.length - 1} reached={lastReached} />
              <Stop status={stop?.status ?? 'ended'} x={swing(i)} />
            </div>
            <div className="flex min-w-0 flex-1 items-center py-2">
              {stop ? (
                <StopCard {...stop} />
              ) : (
                <button type="button" aria-expanded={endedShown} onClick={() => setEndedShown(!endedShown)} className="card flex min-w-0 flex-1 items-center gap-2 py-3 pr-3 pl-4 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg leading-tight font-bold">{text.today.endedCount(ended.length)}</span>
                    <span className="block text-[0.95rem] leading-tight font-semibold text-muted">{endedShown ? text.today.hideEnded : text.today.showEnded}</span>
                  </span>
                  <ChevronDown size={24} strokeWidth={3} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${endedShown ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Satu ruas jalan per baris, jadi tingginya mengikuti isi kartu walaupun teksnya diperbesar. */
function Trail({ index, last, reached }: { index: number; last: number; reached: number }) {
  const x = swing(index)
  const before = (swing(index - 1 + SWING.length) + x) / 2
  const after = (x + swing(index + 1)) / 2
  const color = (done: boolean) => (done ? 'var(--sun)' : 'var(--line)')
  return (
    <svg
      className="absolute inset-0 size-full"
      viewBox={`0 0 ${RAIL} 100`}
      preserveAspectRatio="none"
      fill="none"
      strokeWidth={14}
      aria-hidden="true"
    >
      {index > 0 && (
        <path d={`M${before} -0.5C${before} 25 ${x} 25 ${x} 50`} stroke={color(index <= reached)} vectorEffect="non-scaling-stroke" />
      )}
      {index < last && (
        <path d={`M${x} 50C${x} 75 ${after} 75 ${after} 100.5`} stroke={color(index < reached)} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  )
}

function Stop({ status, x }: { status: ServiceStatus; x: number }) {
  const size = status === 'live' ? 74 : 54
  const Icon = status === 'live' ? (branch.features.scan ? ScanLine : UserRoundCheck) : status === 'ended' ? Check : Clock3
  const face = {
    live: keyStyle('primary'),
    ended: { '--key-face': 'var(--sun)', '--key-edge': 'var(--sun-edge)', '--key-text': 'var(--shade)' },
    upcoming: { '--key-face': 'var(--quiet)', '--key-edge': 'var(--edge)', '--key-text': 'var(--on-quiet)' },
  }[status]
  return (
    <span className="absolute top-1/2 -translate-1/2" style={{ left: x, width: size, height: size }} aria-hidden="true">
      {status === 'live' && <span className="absolute inset-0 animate-halo rounded-full bg-primary" />}
      <span
        className="relative flex size-full items-center justify-center rounded-full"
        style={{ ...face, background: 'var(--key-face)', color: 'var(--key-text, var(--on-face))', boxShadow: '0 5px 0 var(--key-edge)' }}
      >
        <Icon size={size * 0.46} strokeWidth={3} />
      </span>
    </span>
  )
}

function StopCard({ service, status }: { service: Service; status: ServiceStatus }) {
  const { present } = service
  const { opensAt, closesAt } = attendanceWindow(service)
  const start = formatClock(toInstant(service.date, service.time))
  if (status === 'live')
    return (
      <div className="card min-w-0 flex-1 border-primary/35 p-4">
        <h3 className="text-xl leading-tight">{service.name}</h3>
        <p className="font-bold text-muted">
          {start}, {text.today.present(present)}
        </p>
        <Link to={`/absen/${service.id}`} className="key mt-2 w-full" style={keyStyle('primary')} aria-label={`${text.today.attend} ${service.name}`}>
          {text.today.attend}
        </Link>
        <p className="mt-1 text-center text-sm font-semibold text-muted">{text.today.closesAt(formatClock(closesAt))}</p>
      </div>
    )
  const body = (
    <>
      <h3 className="text-lg leading-tight">{service.name}</h3>
      <p className="text-[0.95rem] font-semibold text-muted">
        {status === 'ended' ? text.today.ended(present) : `${start}. ${text.today.opensAt(formatClock(opensAt))}`}
      </p>
    </>
  )
  return status === 'ended' ? (
    <Link to={`/absen/${service.id}`} className="card min-w-0 flex-1 px-4 py-3">
      {body}
    </Link>
  ) : (
    <div className="min-w-0 flex-1 px-4 py-3">{body}</div>
  )
}
