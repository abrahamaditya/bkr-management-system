import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { axisTicks } from '../domain/report'
import type { Section } from '../report/content'
import { text } from '../text/id'

export function Chart({ section }: { section: Section }) {
  if (section.kind === 'bars') return <Bars section={section} />
  if (section.kind === 'months') return <Months section={section} />
  return <Weeks section={section} />
}

/** Setiap batang sudah menampilkan nama dan angkanya, jadi tidak ada yang perlu disentuh dulu untuk membacanya. */
function Bars({ section }: { section: Section }) {
  const highest = Math.max(1, ...section.marks.map((mark) => mark.value))
  return (
    <ul className="space-y-1">
      {section.marks.map((mark) => {
        const row = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="leading-tight font-bold">{mark.label}</span>
              {mark.note && <span className="shrink-0 text-sm text-muted">{mark.note}</span>}
              {mark.to && <ChevronRight size={18} strokeWidth={3} aria-hidden="true" className="shrink-0 self-center text-muted" />}
            </span>
            <span className="mt-1 flex items-center">
              {mark.value > 0 && (
                <span
                  aria-hidden="true"
                  className="mr-2 h-4 min-w-[3px] rounded-r-md bg-primary"
                  style={{ width: `calc((100% - 3.5rem) * ${mark.value / highest})` }}
                />
              )}
              <span className="font-display text-lg leading-none font-bold tabular-nums">{mark.shown}</span>
            </span>
          </>
        )
        return (
          <li key={mark.label}>
            {mark.to ? (
              <Link to={mark.to} className="-mx-2 block rounded-xl px-2 py-1.5 hover:bg-canvas">{row}</Link>
            ) : (
              <div className="py-1.5">{row}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Months({ section }: { section: Section }) {
  const highest = Math.max(1, ...section.marks.map((mark) => mark.value))
  return (
    <ol className="flex h-44">
      {section.marks.map((mark, i) => (
        <li key={section.rows[i]![0]} className="relative flex min-w-0 max-w-16 flex-1 flex-col items-center justify-end">
          <span className="font-display leading-tight font-bold tabular-nums">{mark.shown}</span>
          <span
            aria-hidden="true"
            className="w-[60%] max-w-6 rounded-t-sm bg-primary"
            style={{ height: `${(mark.value / highest) * 76}%` }}
          />
          <span className="w-full border-t border-line pt-1 text-center text-sm font-semibold text-muted">
            <span aria-hidden="true">{mark.label.slice(0, 3)}</span>
            <span className="sr-only">{mark.label}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

const HEIGHT = 200
const PAD = { top: 16, right: 14, bottom: 28, left: 34 }

function Weeks({ section: { title, marks, dates = [], columns, rows } }: { section: Section }) {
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
  const inner = width - PAD.left - PAD.right
  const x = days.map((day) => (span === 0 ? PAD.left + inner / 2 : PAD.left + ((day - days[0]!) / span) * inner))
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

  return (
    <>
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
              <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted text-[0.8rem] font-semibold tabular-nums">{tick}</text>
            </g>
          ))}
          {labels.map(({ i, label }) => (
            <text key={i} x={x[i]} y={HEIGHT - 8} textAnchor={span === 0 ? 'middle' : 'start'} className="fill-muted text-[0.85rem] font-semibold">{label}</text>
          ))}
          <path d={`${line}L${x[end]} ${y(0)}L${x[0]} ${y(0)}Z`} fill="var(--primary)" opacity={0.1} />
          <path d={line} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          {at !== null && <line x1={x[at]} x2={x[at]} y1={PAD.top} y2={y(0)} stroke="var(--muted)" />}
          <circle cx={x[at ?? end]} cy={y(marks[at ?? end]!.value)} r={6} fill="var(--primary)" stroke="var(--surface)" strokeWidth={2} />
        </svg>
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
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer content-center font-bold text-primary">{text.report.table}</summary>
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-left text-sm text-muted">
              <th className="pb-1">{columns[0]}</th>
              <th className="pb-1 text-right">{columns[1]}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={dates[i]} className="border-t border-line">
                <td className="py-1.5">{row[0]}</td>
                <td className="py-1.5 text-right font-bold">{row[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
