import { ChevronRight } from 'lucide-react'
import { Link, Navigate } from 'react-router'
import { KidTrio } from '../components/Art'
import { keyStyle } from '../components/ui'
import { Loaded } from '../components/data'
import type { Service } from '../data/api'
import { useNow, useToday } from '../data/provider'
import { attendanceWindow, serviceStatus } from '../domain/attendance'
import { formatClock, toInstant } from '../domain/time'
import { text } from '../text/id'

/** Pintu tombol Absen: langsung masuk kalau hanya satu kegiatan yang sedang buka. */
export function AttendPicker() {
  const query = useToday()
  return <Loaded query={query}>{(data) => <Picker todays={data.services} />}</Loaded>
}

function Picker({ todays }: { todays: Service[] }) {
  const now = useNow()
  const live = todays.filter((s) => serviceStatus(s, now) === 'live')
  if (live.length === 1) return <Navigate to={`/absen/${live[0]!.id}`} replace />

  if (live.length === 0) {
    const next = todays.find((s) => serviceStatus(s, now) === 'upcoming')
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 pt-20 text-center">
        <KidTrio className="w-60" />
        <h1 className="mt-6 text-3xl leading-tight">{text.attend.noneTitle}</h1>
        <p className="mt-2 text-lg text-muted">
          {next
            ? text.attend.nextOpens(next.name, formatClock(attendanceWindow(next).opensAt))
            : todays.length > 0
              ? text.attend.noneLeft
              : text.today.empty}
        </p>
        <Link to="/" className="key mt-6 w-full" style={keyStyle('primary')}>
          {text.attend.toToday}
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl px-4 pt-[calc(2rem+env(safe-area-inset-top))] lg:pt-14">
      <h1 className="text-3xl leading-tight">{text.attend.pickTitle}</h1>
      <ul className="mt-5 space-y-3">
        {live.map((service) => (
          <li key={service.id}>
            <Link to={`/absen/${service.id}`} className="card flex items-center gap-3 p-5 hover:border-primary/50">
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl leading-tight font-bold">{service.name}</span>
                <span className="font-semibold text-muted">
                  {formatClock(toInstant(service.date, service.time))}, {text.today.present(service.present)}
                </span>
              </span>
              <ChevronRight size={28} strokeWidth={3} className="text-primary" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
