import { BellRing, CalendarDays, ChevronRight, Shirt, StickyNote } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { Duties } from '../components/Duties'
import { Page } from '../components/Page'
import { keyStyle } from '../components/ui'
import type { MyRosterDay } from '../data/api'
import { useData } from '../data/provider'
import { usePush } from '../data/push'
import { useMyRoster } from '../data/roster'
import { daysBetween } from '../domain/calendar'
import { formatLongDate, formatShortDate } from '../domain/time'
import { text } from '../text/id'

const copy = text.myRoster
/** 'Hari ini', 'Besok', atau '3 hari lagi'. */
export function awayText(today: string, day: string) {
  const away = daysBetween(today, day)
  return away <= 0 ? copy.today : away === 1 ? copy.tomorrow : copy.inDays(away)
}
const fullRoster = (day: string) => `/jadwal?bulan=${day.slice(0, 7)}&tanggal=${day}`

export function MyRoster() {
  const { role } = useSession()
  const query = useMyRoster()
  return (
    <Page title={copy.title} width="2xl">
      <Loaded query={query}>
        {({ linked, days }) =>
          days.length > 0 ? (
            <>
              <Remind />
              <ol className="mt-2 grid gap-4">
                {days.map((day, i) => <Day key={day.day} day={day} next={i === 0} />)}
              </ol>
            </>
          ) : (
            <div className="flex flex-col items-center py-12 text-center">
              <KidTrio className="w-56" />
              <h2 className="mt-4 text-2xl leading-tight">{linked ? copy.none : copy.notLinked}</h2>
              <p className="mt-1 max-w-sm text-lg text-muted">{linked ? copy.noneBody : copy.notLinkedBody}</p>
              <Link to={!linked && role === 'superadmin' ? '/akun' : '/jadwal'} className="key mt-5" style={keyStyle('primary')}>
                {!linked && role === 'superadmin' ? copy.connect : copy.whole}
              </Link>
            </div>
          )
        }
      </Loaded>
    </Page>
  )
}

/** Hanya selama notifikasinya belum menyala di HP ini dan masih bisa dinyalakan. */
function Remind() {
  const status = usePush().data
  if (!status || status.settings.on || (status.blocker && status.blocker !== 'install')) return null
  return (
    <Link to="/pengaturan" className="mt-2 mb-4 flex items-center gap-3 rounded-3xl bg-primary-soft px-4 py-3 text-primary">
      <BellRing size={26} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-extrabold">{copy.remind}</span>
        <span className="block text-[0.95rem] leading-snug text-ink">{copy.remindBody}</span>
      </span>
      <ChevronRight size={22} strokeWidth={3} aria-hidden="true" className="shrink-0" />
    </Link>
  )
}

function Day({ day, next }: { day: MyRosterDay; next: boolean }) {
  const { today } = useData()
  return (
    <li className={`card overflow-hidden ${next ? 'border-primary/35' : ''}`}>
      <div className={`flex items-center justify-between gap-3 px-5 py-3 ${next ? 'bg-primary-soft' : ''}`}>
        <div>
          <h2 className="text-xl leading-tight">{formatLongDate(day.day)}</h2>
          {day.title && <p className="font-bold">{day.title}</p>}
        </div>
        <p className={`shrink-0 rounded-full px-3 py-1 font-bold ${next ? 'bg-primary text-on-face' : 'bg-canvas text-muted'}`}>
          {awayText(today, day.day)}
        </p>
      </div>
      <div className={`px-5 pb-4 ${next ? 'pt-3' : ''}`}>
        <Duties tasks={day.tasks} heading="h3" />
        {day.leave && <p className="mt-3 rounded-2xl bg-warn-soft px-4 py-2.5 font-bold text-warn first:mt-0">{copy.leave}</p>}
        {day.dressCode && <Info icon={Shirt} label={text.roster.dressCode} value={day.dressCode} />}
        {day.note && <Info icon={StickyNote} label={text.roster.note} value={day.note} />}
        <Link to={fullRoster(day.day)} aria-label={copy.full(formatShortDate(day.day))} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold text-primary">
          <CalendarDays size={20} strokeWidth={2.8} aria-hidden="true" />
          {copy.whole}
        </Link>
      </div>
    </li>
  )
}

const Info = ({ icon: Icon, label, value }: { icon: typeof Shirt; label: string; value: string }) => (
  <p className="mt-2 flex items-start gap-2">
    <Icon size={20} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
    <span><span className="text-muted">{label}:</span> <span className="font-bold">{value}</span></span>
  </p>
)
