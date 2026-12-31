import { Link, Navigate } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { Blank } from '../components/Frame'
import { Puppet } from '../components/Puppet'
import { Page } from '../components/Page'
import { LinkRow, Rows } from '../components/rows'
import { serviceLook } from '../components/serviceLook'
import { keyStyle } from '../components/ui'
import type { Service } from '../data/api'
import { useNow, useToday } from '../data/provider'
import { attendanceWindow, serviceStatus } from '../domain/attendance'
import { formatClock, toInstant } from '../domain/time'
import { text } from '../text/id'

/** Pintu tombol Absen: langsung masuk kalau hanya satu kegiatan yang sedang buka. */
export function AttendPicker() {
  const query = useToday()
  return <Loaded page query={query}>{(data) => <Picker todays={data.services} />}</Loaded>
}

function Picker({ todays }: { todays: Service[] }) {
  const now = useNow()
  const live = todays.filter((s) => serviceStatus(s, now) === 'live')
  if (live.length === 1) return <Navigate to={`/absen/${live[0]!.id}`} replace />

  if (live.length === 0) {
    const next = todays.find((s) => serviceStatus(s, now) === 'upcoming')
    return (
      <Blank>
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
      </Blank>
    )
  }

  return (
    <Page title={text.attend.pickTitle}>
      <div>
        <Rows>
          {live.map((service) => (
            <LinkRow key={service.id} to={`/absen/${service.id}`} lead={<Puppet {...serviceLook(service.name)} place="box" className="size-14" />} title={service.name}>
              {formatClock(toInstant(service.date, service.time))}, {text.today.present(service.present)}
            </LinkRow>
          ))}
        </Rows>
      </div>
    </Page>
  )
}
