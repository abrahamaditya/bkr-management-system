import { ChartColumn, ChartPie, ChartSpline, ChevronRight, ListFilter, ListOrdered, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { axisTicks } from '../domain/report'
import type { FollowUpId, Mark, Section, Series, Tone } from '../report/content'
import { trendOf, type Trend } from '../report/trend'
import { text } from '../text/id'
import { Place } from './rows'
import { Avatar, tabLook } from './ui'

export type Shape = 'garis' | 'batang' | 'lingkaran' | 'angka'
const SHAPE_ICONS: Record<Shape, LucideIcon> = { garis: ChartSpline, batang: ChartColumn, lingkaran: ChartPie, angka: ListOrdered }
const ink = (tone: Tone) => `var(--chart-${tone})`

/** Bentuk yang cocok untuk datanya. Yang pertama dipakai kalau belum dipilih. Lingkaran hanya untuk bagian dari satu jumlah. */
export function shapesOf({ kind, marks, whole }: Section): Shape[] {
  if (kind === 'people') return []
  if (kind === 'trends') return ['garis', 'angka']
  if (kind === 'weeks') return ['garis', 'batang', 'angka']
  if (kind === 'months') return ['batang', 'garis', 'angka']
  if (!whole || marks.filter((mark) => mark.value > 0).length < 2) return ['batang', 'angka']
  return marks.length <= 4 ? ['lingkaran', 'batang', 'angka'] : ['batang', 'lingkaran', 'angka']
}

export function ShapePicker({ section, shape, onChange }: { section: Section; shape: Shape; onChange: (shape: Shape) => void }) {
  return (
    <div role="group" aria-label={text.report.shapeOf(section.title)} className="flex shrink-0 rounded-full bg-sheet/55 p-1">
      {shapesOf(section).map((item) => {
        const Icon = SHAPE_ICONS[item]
        return (
          <button
            key={item}
            type="button"
            title={text.report.shapes[item]}
            aria-label={text.report.shapes[item]}
            aria-pressed={item === shape}
            onClick={() => onChange(item)}
            className={`inline-flex size-10 items-center justify-center rounded-full ${tabLook(item === shape)}`}
          >
            <Icon size={20} strokeWidth={2.6} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

export interface ChartActions {
  /** Menyaring satu kegiatan di halaman yang sama. */
  onPick?: (service: string) => void
  /** Membuka rekap satu ibadah. */
  onOpen?: (service: string) => void
  /** Membuka daftar nama dalam satu rentang kali hadir atau kali melayani. */
  onRange?: (range: [number, number]) => void
  /** Membuka daftar anak di FU-1. */
  onList?: (id: FollowUpId) => void
}

export function Chart({ section, shape = shapesOf(section)[0], onPick, onOpen, onRange, onList }: { section: Section; shape?: Shape } & ChartActions) {
  if (section.kind === 'people') return <People section={section} />
  if (shape === 'angka') return <Numbers section={section} />
  if (shape === 'lingkaran') return <Ring section={section} onList={onList} />
  if (section.kind === 'trends') return <Trends series={section.series!} onOpen={onOpen} />
  if (section.kind === 'steps') return <Steps section={section} />
  if (section.kind === 'bars') return <Bars section={section} onPick={section.byService ? onPick : undefined} onOpen={section.byService ? onOpen : undefined} onRange={onRange} onList={onList} />
  if (section.kind === 'months' && shape === 'batang') return <Months section={section} />
  return <Plot section={section} bars={shape === 'batang'} />
}

/** Setiap batang sudah menampilkan nama dan angkanya, jadi tidak ada yang perlu disentuh dulu untuk membacanya. */
function Bars({ section, onPick, onOpen, onRange, onList }: { section: Section } & ChartActions) {
  const highest = Math.max(1, ...section.marks.map((mark) => mark.value))
  const act = (mark: Mark) => (mark.range && onRange ? () => onRange(mark.range!) : mark.list && onList ? () => onList(mark.list!) : onOpen ? () => onOpen(mark.label) : undefined)
  const link = '-mx-2 block w-full min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left hover:bg-canvas'
  const row = (mark: Mark) => (
    <>
      <span className="flex items-baseline gap-x-3">
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
          <span className="leading-tight font-bold">{mark.label}</span>
          {mark.note && <span className="text-sm text-muted">{mark.note}</span>}
        </span>
        {(mark.to || act(mark)) && <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="-ml-1.5 shrink-0 self-center text-muted" />}
      </span>
      <span className="mt-1.5 flex items-center">
        {mark.value > 0 && (
          <span
            aria-hidden="true"
            className="mr-2.5 h-5 min-w-[3px] origin-left animate-grow rounded-r-lg"
            style={{ background: ink(mark.tone ?? section.tint), width: `calc((100% - ${mark.shown.length > 6 ? 7 : 3.5}rem) * ${mark.value / highest})` }}
          />
        )}
        <span className="font-display text-lg leading-none font-bold whitespace-nowrap tabular-nums">{mark.shown}</span>
      </span>
    </>
  )
  return (
    <ul className="space-y-2">
      {section.marks.map((mark) => (
        <li key={mark.label} className="flex items-center gap-2">
          {mark.to ? (
            <Link to={mark.to} className={link}>{row(mark)}</Link>
          ) : act(mark) ? (
            <button type="button" onClick={act(mark)} className={link}>{row(mark)}</button>
          ) : (
            <div className="min-w-0 flex-1 py-1.5">{row(mark)}</div>
          )}
          {onPick && section.marks.length > 1 && (
            <button type="button" title={text.report.only(mark.label)} aria-label={text.report.only(mark.label)} onClick={() => onPick(mark.label)} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-tile text-primary hover:bg-canvas">
              <ListFilter size={20} strokeWidth={2.8} aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Banyak angka yang berurutan, misalnya umur 0 sampai 15 tahun. Satu baris pendek untuk setiap angka. */
function Steps({ section }: { section: Section }) {
  const highest = Math.max(1, ...section.marks.map((mark) => mark.value))
  return (
    <ul className="space-y-1">
      {section.marks.map((mark) => (
        <li key={mark.label} className="grid min-h-7 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3">
          <span className="text-[0.95rem] leading-tight">{mark.label}</span>
          <span className="flex items-center">
            {mark.value > 0 && (
              <span aria-hidden="true" className="mr-2 h-4.5 min-w-[3px] origin-left animate-grow rounded-r-md" style={{ background: ink(mark.tone ?? section.tint), width: `calc((100% - 3rem) * ${mark.value / highest})` }} />
            )}
            <span className="font-display leading-none font-bold tabular-nums">{mark.shown}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Nama anak atau kakak, dari yang paling sering. Di HP inisialnya disembunyikan, supaya namanya tidak terjepit di samping medali. */
function People({ section }: { section: Section }) {
  if (section.marks.length === 0) return <p className="py-6 text-center text-muted">{section.empty ?? text.kids.none}</p>
  return (
    <ol className="divide-y divide-line">
      {section.marks.map((mark) => {
        const row = (
          <>
            <Place rank={mark.rank} />
            <Avatar id={mark.id!} name={mark.label} size={38} className="max-sm:hidden" />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="line-clamp-2 leading-tight font-bold">{mark.label}</span>
              {mark.note && <span className="block text-sm text-muted">{mark.note}</span>}
            </span>
            <span className="shrink-0 font-display font-bold tabular-nums">{mark.shown}</span>
          </>
        )
        const look = '-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2'
        return (
          <li key={mark.id}>
            {mark.to ? (
              <Link to={mark.to} className={`${look} hover:bg-canvas`}>
                {row}
                <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="-ml-1 shrink-0 text-muted" />
              </Link>
            ) : (
              <div className={`${look} pr-[2.125rem]`}>{row}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

const WAY: Record<Trend['way'], string> = { up: 'text-success', down: 'text-danger', flat: 'text-muted' }
/** Tinggi dua baris angka tren, supaya tidak keluar dari grafiknya. */
const keep = (at: number, top: number, bottom: number) => Math.min(bottom - 18, Math.max(top + 18, at))

const SMALL = { width: 260, height: 72, edge: 6 }
/** Satu grafik kecil untuk setiap ibadah. Skalanya sendiri-sendiri, supaya naik turunnya ibadah yang kecil tetap terlihat. */
function Trends({ series, onOpen }: { series: Series[]; onOpen?: (service: string) => void }) {
  return (
    <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
      {series.map((item) => (
        <li key={item.name}>
          <button type="button" onClick={() => onOpen?.(item.name)} className="-mx-2 block w-[calc(100%+1rem)] rounded-2xl px-2 py-2.5 text-left hover:bg-canvas">
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 leading-tight font-bold">{item.name}</span>
              <span className="font-display font-bold tabular-nums">{item.average}</span>
              <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="-ml-0.5 shrink-0 self-center text-muted" />
            </span>
            <Spark series={item} />
            <span className="block text-sm text-muted">{item.note}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Spark({ series: { dates, values, tone } }: { series: Series }) {
  const days = dates.map((date) => Date.parse(date))
  const span = days.at(-1)! - days[0]!
  const top = Math.max(1, ...values)
  const inner = SMALL.height - SMALL.edge * 2
  const x = (i: number) => (span === 0 ? SMALL.width / 2 : ((days[i]! - days[0]!) / span) * SMALL.width)
  const y = (value: number) => SMALL.height - SMALL.edge - (value / top) * inner
  const line = values.map((value, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(value)}`).join('')
  const trend = trendOf(dates, values)
  return (
    <span className="mt-1.5 flex gap-2">
      <svg viewBox={`0 0 ${SMALL.width} ${SMALL.height}`} preserveAspectRatio="none" aria-hidden="true" className="block h-18 min-w-0 flex-1">
        <line x1={0} x2={SMALL.width} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" stroke={ink(tone)} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {trend && <path d={`M${x(0)} ${y(trend.line[0])}L${SMALL.width} ${y(trend.line[1])}`} stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 5" opacity={0.65} vectorEffect="non-scaling-stroke" />}
      </svg>
      {trend && (
        <span className="relative w-14 shrink-0">
          <TrendNote trend={trend} className="absolute left-0 -translate-y-1/2" top={keep(y(trend.line[1]), 0, SMALL.height)} />
        </span>
      )}
    </span>
  )
}

/** LP-13: naik atau turun berapa persen, tepat di ujung garis trennya. */
const TrendNote = ({ trend: { way, label, value }, className, top, left }: { trend: Trend; className: string; top: number; left?: number }) => (
  <span className={`block leading-tight whitespace-nowrap ${WAY[way]} ${className}`} style={{ top, left }}>
    <span className="block text-sm font-bold">{label} </span>
    {value && <span className="block font-display text-lg leading-none font-bold tabular-nums">{value}</span>}
  </span>
)

function Months({ section }: { section: Section }) {
  const highest = Math.max(1, ...section.marks.map((mark) => mark.value))
  return (
    <ol className="flex h-48 justify-around">
      {section.marks.map((mark, i) => (
        <li key={section.rows[i]![0]} className="relative flex min-w-0 max-w-20 flex-1 flex-col items-center justify-end">
          <span className="font-display leading-tight font-bold tabular-nums">{mark.shown}</span>
          <span
            aria-hidden="true"
            className="mt-0.5 w-[60%] max-w-10 origin-bottom animate-tall rounded-t-lg"
            style={{ background: ink(section.tint), height: `${(mark.value / highest) * 74}%` }}
          />
          <span className="w-full border-t border-line pt-1 text-center text-sm text-muted">
            <span aria-hidden="true">{mark.label.slice(0, 3)}</span>
            <span className="sr-only">{mark.label}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

const RADIUS = 44
const AROUND = 2 * Math.PI * RADIUS
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
const share = (value: number, total: number) => `${Math.round((value / total) * 100)}%`

/** Bagian dari satu jumlah. Angka dan persennya tertulis di samping, jadi warnanya tidak perlu ditebak. */
function Ring({ section: { marks, tint }, onList }: { section: Section } & Pick<ChartActions, 'onList'>) {
  const [at, setAt] = useState<number | null>(null)
  const total = marks.reduce((sum, mark) => sum + mark.value, 0)
  const chosen = at === null ? null : marks[at]!
  let from = 0
  return (
    <div className="@container">
      <div className="grid items-center gap-x-6 gap-y-5 @min-[22rem]:grid-cols-[9.5rem_minmax(0,1fr)]">
        <div className="relative mx-auto size-38">
          <svg viewBox="0 0 120 120" aria-hidden="true" className="size-full -rotate-90">
            {marks.map((mark, i) => {
              if (mark.value === 0) return null
              const length = (mark.value / total) * AROUND
              const start = from
              from += length
              return (
                <circle
                  key={mark.label}
                  cx={60}
                  cy={60}
                  r={RADIUS}
                  fill="none"
                  stroke={ink(mark.tone ?? tint)}
                  strokeWidth={at === i ? 24 : 19}
                  strokeDasharray={`${Math.max(1, length - 2.5)} ${AROUND}`}
                  strokeDashoffset={-start}
                  className="transition-[stroke-width]"
                  onPointerEnter={() => setAt(i)}
                  onPointerLeave={() => setAt(null)}
                />
              )
            })}
          </svg>
          <p aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-display text-2xl leading-none font-bold tabular-nums">{chosen ? chosen.shown : number.format(total)}</span>
            <span className="mt-0.5 text-sm leading-tight text-muted">{chosen ? share(chosen.value, total) : text.report.total}</span>
          </p>
        </div>
        <ul className="space-y-1">
          {marks.map((mark, i) => {
            const row = (
              <>
                <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full" style={{ background: ink(mark.tone ?? tint) }} />
                <span className="min-w-0 flex-1 leading-tight font-bold">{mark.label}</span>
                <span className="text-sm text-muted tabular-nums">{share(mark.value, total)}</span>
                <span className="min-w-7 text-right font-display text-lg leading-none font-bold tabular-nums">{mark.shown}</span>
              </>
            )
            const point = { onPointerEnter: () => setAt(i), onPointerLeave: () => setAt(null), onFocus: () => setAt(i), onBlur: () => setAt(null) }
            const look = `flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-1.5 ${at === i ? 'bg-canvas' : ''}`
            return (
              <li key={mark.label}>
                {mark.to ? (
                  <Link to={mark.to} className={look} {...point}>
                    {row}
                    <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="-mx-1 shrink-0 text-muted" />
                  </Link>
                ) : mark.list && onList ? (
                  <button type="button" onClick={() => onList(mark.list!)} className={`${look} w-full text-left`} {...point}>
                    {row}
                    <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="-mx-1 shrink-0 text-muted" />
                  </button>
                ) : (
                  <div className={look} {...point}>{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

/** Semua kolomnya, sama seperti di berkas Excel. */
function Numbers({ section: { marks, columns, rows, title } }: { section: Section }) {
  const shown = (cell: string | number | null, i: number) => (typeof cell === 'number' ? (cell === marks[i]?.value ? marks[i].shown : number.format(cell)) : cell)
  return (
    <table aria-label={title} className="w-full leading-snug tabular-nums">
      <thead>
        <tr className="align-bottom text-sm text-muted">
          {columns.map((column, i) => <th key={column} className={`pb-2 font-bold ${i === 0 ? 'text-left' : 'pl-3 text-right'}`}>{column}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-t border-line">
            {row.map((cell, n) => <td key={columns[n]} className={`py-2.5 ${n === 0 ? 'text-left font-bold' : 'pl-3 text-right'} ${n > 0 && n === row.length - 1 ? 'font-bold' : ''}`}>{shown(cell, i)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const HEIGHT = 220
const PAD = { top: 30, right: 14, bottom: 28, left: 34 }
/** Tempat angka tren di kanan garisnya. */
const NOTE = 62

/** Garis atau batang menurut tanggalnya. Angkanya muncul di titik yang disentuh, dan yang tertinggi selalu tertulis. */
function Plot({ section: { title, tint, marks, dates = [], trend: withTrend }, bars }: { section: Section; bars: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const ticks = axisTicks(Math.max(...marks.map((mark) => mark.value)))
  const days = dates.map((date) => Date.parse(date))
  const span = days.at(-1)! - days[0]!
  const color = ink(tint)
  const trend = withTrend ? trendOf(dates, marks.map((mark) => mark.value)) : null
  const right = trend ? NOTE : PAD.right
  const thick = bars ? Math.min(28, ((width - PAD.left - right) / marks.length) * 0.66) : 0
  const left = PAD.left + thick / 2 + (bars ? 4 : 0)
  const inner = width - left - right - thick / 2
  const x = days.map((day) => (span === 0 ? left + inner / 2 : left + ((day - days[0]!) / span) * inner))
  const y = (value: number) => HEIGHT - PAD.bottom - (value / ticks.at(-1)!) * (HEIGHT - PAD.top - PAD.bottom)
  const line = marks.map((mark, i) => `${i === 0 ? 'M' : 'L'}${x[i]} ${y(mark.value)}`).join('')

  // Nama bulan di minggu pertamanya. Yang terlalu rapat dilewati.
  const labels: { i: number; label: string }[] = []
  dates.forEach((date, i) => {
    if (i > 0 && date.slice(0, 7) === dates[i - 1]!.slice(0, 7)) return
    const last = labels.at(-1)
    if (last && x[i]! - x[last.i]! < 32) return
    labels.push({ i, label: text.months[Number(date.slice(5, 7)) - 1]!.slice(0, 3) })
  })

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const from = event.clientX - event.currentTarget.getBoundingClientRect().left
    setAt(x.reduce((best, position, i) => (Math.abs(position - from) < Math.abs(x[best]! - from) ? i : best), 0))
  }
  const step = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!move) return
    event.preventDefault()
    setAt((current) => Math.min(marks.length - 1, Math.max(0, (current ?? marks.length - 1) + move)))
  }
  const chosen = at === null ? undefined : marks[at]
  const end = marks.length - 1
  const top = marks.reduce((best, mark, i) => (mark.value > marks[best]!.value ? i : best), 0)

  return (
    <div
      ref={box}
      tabIndex={0}
      role="group"
      aria-label={title}
      onPointerMove={follow}
      onPointerDown={follow}
      onPointerLeave={(event) => event.pointerType === 'mouse' && setAt(null)}
      onFocus={() => setAt((current) => current ?? end)}
      onBlur={() => setAt(null)}
      onKeyDown={step}
      className="relative touch-pan-y rounded-xl select-none"
    >
      <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted text-[0.8rem] font-semibold tabular-nums">{tick}</text>
          </g>
        ))}
        {labels.map(({ i, label }) => (
          <text key={i} x={x[i]} y={HEIGHT - 8} textAnchor={span === 0 || bars ? 'middle' : 'start'} className="fill-muted text-[0.85rem] font-semibold">{label}</text>
        ))}
        {bars ? (
          marks.map((mark, i) => (
            <rect key={dates[i]} x={x[i]! - thick / 2} y={y(mark.value)} width={thick} height={y(0) - y(mark.value)} rx={Math.min(6, thick / 3)} fill={color} opacity={at === null || at === i ? 1 : 0.45} />
          ))
        ) : (
          <>
            <path d={`${line}L${x[end]} ${y(0)}L${x[0]} ${y(0)}Z`} fill={color} opacity={0.14} />
            <path d={line} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            {at !== null && <line x1={x[at]} x2={x[at]} y1={PAD.top} y2={y(0)} stroke="var(--muted)" />}
            {[...new Set([top, at ?? end])].map((i) => <circle key={i} cx={x[i]} cy={y(marks[i]!.value)} r={6} fill={color} stroke="var(--sheet)" strokeWidth={2} />)}
          </>
        )}
        {trend && <line x1={x[0]} x2={x[end]} y1={y(trend.line[0])} y2={y(trend.line[1])} stroke="var(--ink)" strokeWidth={2.5} strokeDasharray="7 6" strokeLinecap="round" opacity={0.65} />}
        {at === null && marks[top]!.value > 0 && (
          <text x={Math.min(width - right - 8, Math.max(PAD.left + 10, x[top]!))} y={y(marks[top]!.value) - (bars ? 6 : 13)} textAnchor="middle" className="fill-ink font-display text-base font-bold tabular-nums">{marks[top]!.shown}</text>
        )}
      </svg>
      {trend && <TrendNote trend={trend} className="pointer-events-none absolute" top={keep(y(trend.line[1]), PAD.top, HEIGHT - PAD.bottom) - 18} left={width - right + 10} />}
      {trend && (
        <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pl-8 text-sm text-muted">
          <Legend color={color}>{text.report.legend.value}</Legend>
          <Legend color="var(--ink)" dashed>{trend.range}</Legend>
        </p>
      )}
      <div aria-live="polite">
        {chosen && (
          <p
            className="pointer-events-none absolute top-0 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-note px-3 py-1.5 text-center whitespace-nowrap text-on-note shadow-lg"
            style={{ left: Math.min(width - 76, Math.max(76, x[at!]!)) }}
          >
            <span className="block font-display text-lg leading-tight font-bold">{text.kids.count(chosen.value)}</span>
            <span className="block text-sm leading-tight">{chosen.label}</span>
          </p>
        )}
      </div>
    </div>
  )
}

const Legend = ({ color, dashed = false, children }: { color: string; dashed?: boolean; children: string }) => (
  <span className="inline-flex items-center gap-2">
    <svg width={24} height={6} aria-hidden="true"><line x1={2} x2={22} y1={3} y2={3} stroke={color} strokeWidth={dashed ? 2.5 : 3} strokeLinecap="round" strokeDasharray={dashed ? '5 5' : undefined} opacity={dashed ? 0.65 : 1} /></svg>
    {children}
  </span>
)
