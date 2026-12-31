import { prayerTime } from '../domain/roster'
import { dotted } from '../domain/time'
import { text } from '../text/id'
import { Felt, taskIcon } from './Felt'

interface Task {
  name: string
  note: string | null
}
interface Duty extends Task {
  service: string
  time: string
}

/** Setiap tugas satu baris dengan ikonnya sendiri. */
export const TaskList = ({ tasks, className = '' }: { tasks: Task[]; className?: string }) => (
  <ul className={`grid gap-4 ${className}`}>
    {tasks.map((task, i) => (
      <li key={i} className="flex items-center gap-4 leading-snug">
        <Felt name={taskIcon(task.name)} />
        <span className="min-w-0">
          <span className="block text-lg leading-tight font-bold">{task.name}</span>
          {task.note && <span className="mt-0.5 block text-[0.95rem] text-muted">{task.note}</span>}
        </span>
      </li>
    ))}
  </ul>
)

/** Semua tugas satu kakak di satu tanggal: satu kotak untuk setiap ibadah, dan setiap tugas disebut namanya. */
export function Duties({ tasks, heading: Heading }: { tasks: Duty[]; heading: 'h3' | 'h4' }) {
  const keyOf = (task: Duty) => `${task.time} ${task.service}`
  const services = [...new Map(tasks.map((task) => [keyOf(task), task])).entries()]
  return (
    <div className="grid gap-3">
      {services.map(([key, { service, time }]) => (
        <section key={key} aria-label={service} className="rounded-3xl bg-sheet p-5">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0">
              <Heading className="font-display text-lg leading-tight font-bold text-balance">{service}</Heading>
              <p className="mt-1 text-[0.95rem] leading-snug text-muted">{text.myRoster.prayer(dotted(prayerTime(time)))}</p>
            </div>
            <span className="font-display text-xl leading-tight font-bold tabular-nums">{dotted(time)}</span>
          </div>
          <TaskList tasks={tasks.filter((task) => keyOf(task) === key)} className="mt-4" />
        </section>
      ))}
    </div>
  )
}
