import { CameraOff } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Chip } from '../components/ui'
import { useKids, useData } from '../data/provider'
import type { ListedKid } from '../data/attendance'
import { startScanner, type ScannerState } from '../lib/scanner'
import { text } from '../text/id'
import { KidLine } from './AttendList'

const CORNERS = [
  'top-0 left-0 border-t-8 border-l-8 rounded-tl-3xl',
  'top-0 right-0 border-t-8 border-r-8 rounded-tr-3xl',
  'bottom-0 left-0 border-b-8 border-l-8 rounded-bl-3xl',
  'bottom-0 right-0 border-b-8 border-r-8 rounded-br-3xl',
]

function Camera({ onCode, onSearch }: { onCode: (value: string) => void; onSearch: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<ScannerState>('opening')
  const [attempt, setAttempt] = useState(0)
  const handle = useRef(onCode)
  handle.current = onCode
  useEffect(() => startScanner(video.current!, (code) => handle.current(code), setState), [attempt])

  const problem = state === 'opening' || state === 'ready' ? null : text.attend.camera[state]
  return (
    <div className="relative mx-auto h-[min(52dvh,36rem,calc(100vw-2rem))] w-full max-w-xl overflow-hidden rounded-[2rem] bg-shade text-white">
      <video ref={video} muted playsInline aria-label={text.attend.cameraLabel} className={`size-full object-cover ${state === 'ready' ? '' : 'invisible'}`} />
      {state === 'ready' && (
        <span className="absolute inset-x-[12%] top-[8%] bottom-[18%]" aria-hidden="true">
          {CORNERS.map((corner) => (
            <span key={corner} className={`absolute size-14 border-sun ${corner}`} />
          ))}
          <span className="absolute inset-x-4 h-1 animate-sweep rounded-full bg-sun" />
        </span>
      )}
      {problem ? (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-1 overflow-y-auto p-5 text-center">
          <CameraOff size={36} strokeWidth={2.6} aria-hidden="true" />
          <p className="mt-1 font-display text-xl leading-tight font-bold">{problem.title}</p>
          <p className="font-semibold">{problem.body}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            <Button tone="plain" className="px-4 text-base" onClick={() => setAttempt(attempt + 1)}>{text.login.retry}</Button>
            <Button className="px-4 text-base" onClick={onSearch}>{text.attend.tabSearch}</Button>
          </div>
        </div>
      ) : (
        <p className="absolute inset-x-0 bottom-3 text-center font-display text-lg font-bold drop-shadow-[0_1px_3px_rgb(0_0_0/0.9)]">
          {state === 'ready' ? text.attend.aim : text.attend.cameraOpening}
        </p>
      )}
    </div>
  )
}

interface Props {
  banner: ReactNode
  present: ListedKid[]
  onCode: (value: string) => void
  onSearch: () => void
}

export function ScanPanel({ banner, present, onCode, onSearch }: Props) {
  const last = present[0]
  return (
    <div className="space-y-4">
      <Camera onCode={onCode} onSearch={onSearch} />
      <div className="min-h-28">
        {banner ??
          (last ? (
            <div>
              <h2 className="mb-1 text-lg text-muted">{text.attend.latest}</h2>
              <KidLine item={last} />
            </div>
          ) : (
            <p className="py-8 text-center font-bold text-muted">{text.attend.noneYet}</p>
          ))}
      </div>
      {import.meta.env.DEV && <TryWithoutCamera present={present} onCode={onCode} />}
    </div>
  )
}

/** Hanya di server dev, untuk laptop tanpa kamera atau kartu. */
function TryWithoutCamera({ present, onCode }: Pick<Props, 'present' | 'onCode'>) {
  const { currentScope } = useData()
  const waiting = useKids(currentScope).data?.find((kid) => !present.some((item) => item.kidId === kid.id))
  const last = present[0]
  return (
    <section className="rounded-3xl border-2 border-dashed border-line p-4">
      <h2 className="mb-2 text-base text-muted">{text.attend.demoTitle}</h2>
      <div className="grid grid-cols-2 gap-2">
        <Chip active={false} onClick={() => waiting && onCode(waiting.id)}>{text.attend.demoCard}</Chip>
        <Chip active={false} onClick={() => last && onCode(last.kidId)}>{text.attend.demoSame}</Chip>
        <Chip active={false} onClick={() => onCode('bukan-kartu')}>{text.attend.demoUnknown}</Chip>
      </div>
    </section>
  )
}
