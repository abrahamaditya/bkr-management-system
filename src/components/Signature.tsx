import { PenLine, RotateCcw } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { text } from '../text/id'

/** Ukuran bidang gambarnya. Sama dengan yang dipakai di PDF. */
export const SIGNATURE = { width: 1000, height: 400 }
const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** Lebih pendek dari ini biasanya sentuhan yang tidak sengaja. */
const SHORTEST = 40
/** Batas panjang di database 20.000 huruf. */
const LONGEST = 19_000

type Point = [number, number]
const pathOf = (lines: Point[][]) =>
  lines.map(([first, ...rest]) => `M${first!.join(' ')}${(rest.length > 0 ? rest : [[first![0] + 1, first![1]]]).map((point) => `L${point.join(' ')}`).join('')}`).join('')

export const SignatureImage = ({ strokes, name, className = '' }: { strokes: string; name: string; className?: string }) => (
  <svg viewBox={`0 0 ${SIGNATURE.width} ${SIGNATURE.height}`} role="img" aria-label={text.serviceReport.signatureOf(name)} className={className}>
    <path d={strokes} {...LINE} />
  </svg>
)

/** Tempat menulis tanda tangan dengan jari, stylus, atau mouse. onChange(null) berarti masih kosong. */
export function SignaturePad({ onChange }: { onChange: (strokes: string | null) => void }) {
  const [lines, setLines] = useState<Point[][]>([])
  const drawing = useRef(false)
  const pointOf = (event: PointerEvent): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    const place = (at: number, start: number, size: number, most: number) => Math.min(most, Math.max(0, Math.round(((at - start) / (size || 1)) * most)))
    return [place(event.clientX, box.left, box.width, SIGNATURE.width), place(event.clientY, box.top, box.height, SIGNATURE.height)]
  }
  const start = (event: PointerEvent) => {
    if (event.button > 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drawing.current = true
    const point = pointOf(event)
    setLines((old) => [...old, [point]])
  }
  const draw = (event: PointerEvent) => {
    if (!drawing.current) return
    const point = pointOf(event)
    setLines((old) => {
      const line = old.at(-1)!
      const last = line.at(-1)!
      if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 5 || pathOf(old).length > LONGEST) return old
      return [...old.slice(0, -1), [...line, point]]
    })
  }
  const stop = () => {
    if (!drawing.current) return
    drawing.current = false
    const strokes = pathOf(lines)
    onChange(strokes.length >= SHORTEST ? strokes : null)
  }
  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${SIGNATURE.width} ${SIGNATURE.height}`}
          role="img"
          aria-label={text.serviceReport.draw}
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={stop}
          onPointerCancel={stop}
          className="h-auto w-full cursor-crosshair touch-none rounded-2xl border-2 border-dashed border-primary/50 bg-canvas select-none"
        >
          <line x1={80} x2={920} y1={310} y2={310} stroke="var(--line)" strokeWidth={4} />
          <path d={lines.length > 0 ? pathOf(lines) : undefined} {...LINE} />
        </svg>
        {lines.length === 0 && (
          <p aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 pb-6 font-bold text-muted">
            <PenLine size={20} strokeWidth={2.6} />
            {text.serviceReport.draw}
          </p>
        )}
      </div>
      {lines.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setLines([])
            onChange(null)
          }}
          className="mt-1 inline-flex min-h-11 items-center gap-2 font-bold text-primary"
        >
          <RotateCcw size={18} strokeWidth={2.8} aria-hidden="true" />
          {text.serviceReport.redraw}
        </button>
      )}
    </div>
  )
}
