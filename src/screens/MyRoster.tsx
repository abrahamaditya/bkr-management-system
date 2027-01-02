import { ClipboardList } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { DayFact } from '../components/DayFact'
import { TaskList } from '../components/Duties'
import { ServicePanel, ServiceTitle } from '../components/ServicePanel'
import { Shirt } from '../components/Shirt'
import { keyStyle } from '../components/ui'
import type { MyRosterDay, MyTask } from '../data/api'
import { useData } from '../data/provider'
import { useMyRoster } from '../data/roster'
import { daysBetween } from '../domain/calendar'
import { prayerTime } from '../domain/roster'
import { dotted, formatLongDate } from '../domain/time'
import { text } from '../text/id'
import { ServicePage } from './ServicePage'

const copy = text.myRoster
/** 'Hari ini', 'Besok', atau '3 hari lagi'. */
export function awayText(today: string, day: string) {
  const away = daysBetween(today, day)
  return away <= 0 ? copy.today : away === 1 ? copy.tomorrow : copy.inDays(away)
}

export function MyRoster() {
  const { role } = useSession()
  const query = useMyRoster()
  return (
    <ServicePage title={copy.title}>
      <Loaded query={query}>
        {({ linked, days }) =>
          days.length > 0 ? (
            <>
              <ol className="grid gap-12 lg:grid-cols-2 lg:items-start lg:gap-x-8">
                {days.map((day, i) => <Day key={day.day} day={day} next={i === 0} />)}
              </ol>
              <Link to="/jadwal" className="key mt-10 w-full sm:w-auto" style={keyStyle('plain')}>
                <ClipboardList size={22} strokeWidth={2.6} aria-hidden="true" />
                {copy.whole}
              </Link>
            </>
          ) : (
            <div className="flex flex-col items-center py-12 text-center">
              <KidTrio className="w-56" />
              <h2 className="mt-4 text-2xl leading-tight">{linked ? copy.none : copy.notLinked}</h2>
              <p className="mt-1 max-w-sm text-lg text-muted">{linked ? copy.noneBody : copy.notLinkedBody}</p>
              <Link to={!linked && role === 'superadmin' ? '/akun/saya' : '/jadwal'} className="key mt-5" style={keyStyle('primary')}>
                {!linked && role === 'superadmin' ? copy.connect : copy.whole}
              </Link>
            </div>
          )
        }
      </Loaded>
    </ServicePage>
  )
}

/** Tanggalnya di atas, lalu satu kartu untuk setiap ibadah, lalu yang berlaku sehari penuh. */
function Day({ day, next }: { day: MyRosterDay; next: boolean }) {
  const { today } = useData()
  const keyOf = (task: MyTask) => `${task.time} ${task.service}`
  const services = [...new Set(day.tasks.map(keyOf))].map((key) => day.tasks.filter((task) => keyOf(task) === key))
  return (
    <li className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl leading-tight">{formatLongDate(day.day)}</h2>
          {day.title && <p className="font-bold">{day.title}</p>}
        </div>
        <p className={`shrink-0 rounded-full px-3 py-1 bg-track text-sm font-bold ${next ? '' : 'text-muted'}`}>{awayText(today, day.day)}</p>
      </div>
      {day.leave && <p className="mb-4 rounded-2xl bg-warn-soft px-4 py-2.5 leading-snug font-bold text-warn">{copy.leave}</p>}
      {!day.leave && day.leaveServices && day.leaveServices.length > 0 && (
        <p className="mb-4 rounded-2xl bg-warn-soft px-4 py-2.5 leading-snug font-bold text-warn">
          {text.roster.leaveOnly(day.leaveServices.join(', '))}
        </p>
      )}
      <div className="grid gap-4">
        {services.map((tasks) => <ServiceCard key={tasks[0]!.time + tasks[0]!.service} tasks={tasks} next={next} />)}
      </div>
      {day.dressCode && (
        <dl className="mt-5">
          <DayFact icon={<Shirt dressCode={day.dressCode} className="size-10" />} label={text.roster.dressCode}>{day.dressCode}</DayFact>
        </dl>
      )}
    </li>
  )
}

function ServiceCard({ tasks, next }: { tasks: MyTask[]; next: boolean }) {
  const { service, time } = tasks[0]!
  return (
    <ServicePanel
      name={service}
      strong={next}
      puppet={false}
      head={
        <>
          <ServiceTitle time={time} name={service} />
          <p className="mt-1 text-[0.95rem] leading-snug">{copy.prayer(dotted(prayerTime(time)))}</p>
        </>
      }
    >
      <TaskList tasks={tasks} className="rounded-[1.25rem] bg-sheet p-4" />
    </ServicePanel>
  )
}
