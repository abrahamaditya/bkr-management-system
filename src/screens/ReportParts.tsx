// Bagian Rekap: pilihan hal yang dilihat, angka utama, panel grafik yang bentuknya bisa diganti, dan lembar untuk mengatur susunannya.
import { ArrowDown, ArrowUp, LayoutDashboard, RotateCcw, UsersRound } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { KidTrio } from '../components/Art'
import { Chart, ShapePicker, shapesOf, type ChartActions, type Shape } from '../components/charts'
import { Felt, type FeltName } from '../components/Felt'
import { Toggle } from '../components/form'
import { Puppet, type PuppetName } from '../components/Puppet'
import { choiceLook, KeepPeriod, QUIET, Sheet } from '../components/ui'
import { POPS, TINTS, type Tint } from '../config/menu'
import { arranged, moved, resetReportView, saveReportView, useReportView } from '../lib/reportView'
import type { Section, Stat } from '../report/content'
import { text } from '../text/id'

const copy = text.report
export type Look = { tint: Tint; puppet: PuppetName }

export interface Subject {
  title: string
  felt: FeltName
  look: Look
}
/** Hal yang mau dilihat, selalu sebaris di atas. Di HP gambarnya di atas namanya, di laptop di sampingnya. */
export function Subjects<T extends Subject>({ items, chosen, onChoose }: { items: T[]; chosen: T; onChoose: (item: T) => void }) {
  return (
    <div role="group" aria-label={copy.parts} className="mb-5 grid auto-cols-fr grid-flow-col gap-1 min-[360px]:gap-1.5 sm:gap-3">
      {items.map((item) => {
        const { title, felt } = item
        const active = item === chosen
        return (
          <button
            key={title}
            type="button"
            aria-pressed={active}
            onClick={() => onChoose(item)}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-[1.25rem] px-0.5 pt-2 pb-1.5 text-center md:min-h-19 md:flex-row md:justify-center md:gap-2 md:rounded-[1.5rem] md:px-2 md:py-2 md:text-left xl:gap-3 ${choiceLook(active)}`}
          >
            <Felt name={felt} className="size-10 xl:size-12" />
            <span className="grow content-center text-[clamp(0.69rem,3.5vw,0.95rem)] leading-tight font-bold md:grow-0 xl:text-[1.05rem]">{title}</span>
          </button>
        )
      })}
    </div>
  )
}

export const Nothing = ({ title, children }: { title: string; children?: string }) => (
  <div className="flex flex-col items-center py-12 text-center">
    <KidTrio className="w-52" />
    <h2 className="mt-4 text-2xl"><KeepPeriod>{title}</KeepPeriod></h2>
    {children && <p className="mt-1 max-w-md text-lg text-muted">{children}</p>}
  </div>
)

/** Warna angka di samping angka utamanya. */
const REST: Tint[] = ['pink', 'green', 'purple', 'cyan', 'amber']

/** Satu angka utama dengan bonekanya, lalu angka lain dalam warnanya sendiri. */
function Stats({ stats, look }: { stats: Stat[]; look: Look }) {
  const [main, ...others] = stats
  const colors = REST.filter((tint) => tint !== look.tint)
  return (
    <dl className={`mt-8 grid gap-3 sm:gap-4 ${others.length > 0 ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}`}>
      <div className="relative flex min-h-36 flex-col-reverse justify-center rounded-[1.75rem] py-5 pr-34 pl-6" style={{ background: POPS[look.tint] }}>
        <Puppet {...look} place="hero" />
        <dt className="mt-1 leading-snug font-bold text-balance">{main!.label}</dt>
        <dd className="font-display text-5xl leading-none font-bold tabular-nums">{main!.shown}</dd>
      </div>
      {others.length > 0 && (
        <div className={`grid gap-3 sm:gap-4 ${others.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {others.map((item, i) => (
            <div key={item.label} className={`flex min-h-28 flex-col-reverse justify-center rounded-[1.75rem] py-4 ${others.length === 3 ? 'px-3.5 sm:px-5' : 'px-4 sm:px-5'}`} style={{ background: TINTS[colors[i % colors.length]!][0] }}>
              <dt className={`mt-1 leading-snug text-balance ${others.length === 3 ? 'text-sm sm:text-[0.95rem]' : 'text-[0.95rem]'}`}>{item.label}</dt>
              <dd className={`font-display leading-tight font-bold tabular-nums ${item.shown.length > 6 ? 'text-[clamp(1.05rem,5.6vw,1.5rem)]' : 'text-3xl'}`}>{item.shown}</dd>
            </div>
          ))}
        </div>
      )}
    </dl>
  )
}

export interface BoardActions extends ChartActions {
  /** Membuka daftar lengkap dari satu bagian yang berisi nama. */
  onAll?: (section: Section) => void
}

function Panel({ section, wide, onAll, ...actions }: { section: Section; wide: boolean } & BoardActions) {
  const saved = useReportView().shapes
  const shapes = shapesOf(section)
  const shape = shapes.find((item) => item === saved[section.id]) ?? shapes[0]
  return (
    <section
      aria-label={section.title}
      className={`flex min-w-0 flex-col rounded-[1.75rem] p-3 sm:p-4 ${wide ? 'lg:col-span-2' : ''}`}
      style={{ background: TINTS[section.tint][0], '--tint': TINTS[section.tint][0], '--on-tint': TINTS[section.tint][1] } as CSSProperties}
    >
      <div className="mb-3 flex min-h-12 items-center justify-between gap-3 pl-2">
        <div className="min-w-0">
          <h3 className="text-lg leading-tight">{section.title}</h3>
          {section.about && <p className="mt-0.5 text-[0.95rem] leading-snug text-(--on-tint)">{section.about}</p>}
        </div>
        {shape && <ShapePicker section={section} shape={shape} onChange={(next: Shape) => saveReportView({ shapes: { ...saved, [section.id]: next } })} />}
      </div>
      <div className="paper flex-1 rounded-[1.25rem] bg-sheet p-4 sm:p-5">
        <Chart section={section} shape={shape} {...actions} />
        {onAll && section.kind === 'people' && section.rows.length > section.marks.length && (
          <p className="mt-4 text-center">
            <button type="button" onClick={() => onAll(section)} className={QUIET}>
              <UsersRound size={19} strokeWidth={2.8} aria-hidden="true" />
              {section.kids ? copy.allKids(section.rows.length) : copy.allHelpers(section.rows.length)}
            </button>
          </p>
        )}
      </div>
    </section>
  )
}

/** Yang lebar memakai satu baris penuh. Yang tidak punya pasangan ikut melebar, supaya tidak ada ruang kosong di sampingnya. */
function widths(sections: Section[]): boolean[] {
  const full = ({ kind }: Section) => kind === 'weeks' || kind === 'trends'
  let second = false
  return sections.map((section, i) => {
    const wide = full(section) || (!second && (i === sections.length - 1 || full(sections[i + 1]!)))
    second = !wide && !second
    return wide
  })
}

/** id: nama halamannya, untuk mengingat susunannya. details: bagian yang bukan grafik. Selalu paling bawah, tetapi bisa disembunyikan. */
export function Board({ id, stats, look, note, sections, details, ...actions }: {
  id: string
  stats: Stat[]
  look: Look
  note: ReactNode
  sections: Section[]
  details?: { id: string; title: string; body: ReactNode }
} & BoardActions) {
  const { order, hidden } = useReportView()
  const [open, setOpen] = useState(false)
  const charts = arranged(sections.filter((section) => section.kind !== 'table'), order)
  const shown = charts.filter((section) => !hidden.includes(section.id))
  const wide = widths(shown)
  const numbers = `angka-${id}`
  const parts = [...(stats.length > 0 ? [{ id: numbers, title: copy.summary }] : []), ...charts, ...(details ? [details] : [])]
  return (
    <>
      {stats.length > 0 && !hidden.includes(numbers) && <Stats stats={stats} look={look} />}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-auto text-[0.95rem] leading-snug text-muted">{note}</p>
        {parts.length > 1 && (
          <button type="button" onClick={() => setOpen(true)} className={`${QUIET} ml-auto`}>
            <LayoutDashboard size={19} strokeWidth={2.8} aria-hidden="true" />
            {copy.arrange}
          </button>
        )}
      </div>
      {parts.length > 0 && parts.every((part) => hidden.includes(part.id)) && <p className="mt-10 text-center font-bold">{copy.nothing}</p>}
      {shown.length > 0 && (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
          {shown.map((section, i) => <Panel key={section.id} section={section} wide={wide[i]!} {...actions} />)}
        </div>
      )}
      {details && !hidden.includes(details.id) && details.body}
      {open && <Arrange parts={parts} movable={charts.map((section) => section.id)} onClose={() => setOpen(false)} />}
    </>
  )
}

function Arrange({ parts, movable, onClose }: { parts: { id: string; title: string }[]; movable: string[]; onClose: () => void }) {
  const { order, hidden, shapes } = useReportView()
  const ids = parts.map((part) => part.id)
  const changed = ids.some((id) => hidden.includes(id) || order.includes(id) || id in shapes)
  const arrow = 'inline-flex size-11 items-center justify-center rounded-full text-primary hover:bg-canvas disabled:opacity-30'
  return (
    <Sheet title={copy.arrangeTitle} cross onClose={onClose}>
      <p className="mt-1 text-muted">{copy.arrangeNote}</p>
      <ul className="mt-5 grid gap-2.5">
        {parts.map(({ id, title }) => {
          const at = movable.indexOf(id)
          return (
            <li key={id} className="rounded-[1.25rem] bg-tile py-2 pr-4 pl-4">
              <Toggle label={title} checked={!hidden.includes(id)} onChange={(on) => saveReportView({ hidden: on ? hidden.filter((item) => item !== id) : [...hidden, id] })} />
              {at >= 0 && movable.length > 1 && (
                <div className="-ml-2 flex">
                  <button type="button" aria-label={copy.up(title)} disabled={at === 0} onClick={() => saveReportView({ order: moved(movable, id, -1, order) })} className={arrow}>
                    <ArrowUp size={21} strokeWidth={3} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={copy.down(title)} disabled={at === movable.length - 1} onClick={() => saveReportView({ order: moved(movable, id, 1, order) })} className={arrow}>
                    <ArrowDown size={21} strokeWidth={3} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {changed && (
        <button type="button" onClick={() => resetReportView(ids)} className={`${QUIET} mt-4`}>
          <RotateCcw size={18} strokeWidth={3} aria-hidden="true" />
          {copy.reset}
        </button>
      )}
    </Sheet>
  )
}
