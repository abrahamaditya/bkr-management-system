import { prayerTime } from '../domain/roster'
import { dotted } from '../domain/time'
import { text } from '../text/id'

interface Duty {
  service: string
  time: string
  name: string
  note: string | null
}

/** Semua tugas satu kakak di satu tanggal. Setiap tugas disebut namanya, dikelompokkan per ibadah. */
export function Duties({ tasks, heading: Heading }: { tasks: Duty[]; heading: 'h3' | 'h4' }) {
  const keyOf = (task: Duty) => `${task.time} ${task.service}`
  const services = [...new Map(tasks.map((task) => [keyOf(task), task])).entries()]
  return services.map(([key, { service, time }]) => (
    <section key={key} aria-label={service} className="flex gap-3 border-line not-first:mt-3 not-first:border-t-2 not-first:pt-3">
      <span className="w-14 shrink-0 font-display text-xl leading-tight font-bold text-primary tabular-nums">{dotted(time)}</span>
      <div className="min-w-0 flex-1">
        <Heading className="text-base leading-snug">{service}</Heading>
        <ul className="mt-1 space-y-1.5">
          {tasks.filter((task) => keyOf(task) === key).map((task, i) => (
            <li key={i} className="rounded-xl bg-canvas px-3 py-1.5 leading-snug">
              <span className="font-extrabold">{task.name}</span>
              {task.note && <span className="block text-[0.95rem] leading-snug text-muted">{task.note}</span>}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[0.95rem] leading-snug font-semibold text-muted">{text.myRoster.prayer(dotted(prayerTime(time)))}</p>
      </div>
    </section>
  ))
}
