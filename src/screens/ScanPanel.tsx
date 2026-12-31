import { CameraOff } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, QUIET } from '../components/ui'
import { useKids, useData } from '../data/provider'
import type { ListedKid } from '../data/attendance'
import type { ServiceTime } from '../domain/attendance'
import { startScanner, type ScannerState } from '../lib/scanner'
import { text } from '../text/id'
import { KidLine } from './AttendList'

/** Persegi dan di tengah, seperti QR-nya dan seperti bagian gambar yang dibaca lib/scanner. Di luarnya digelapkan. */
const Aim = () => (
  <span className="relative aspect-square h-[70%] rounded-[14%] shadow-[0_0_0_100vmax_rgb(0_0_0/0.4)]" aria-hidden="true">
    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible fill-none stroke-sun" strokeWidth={3} strokeLinecap="round">
      <path d="M0 26V14A14 14 0 0 1 14 0H26M74 0H86A14 14 0 0 1 100 14V26M100 74V86A14 14 0 0 1 86 100H74M26 100H14A14 14 0 0 1 0 86V74" />
    </svg>
    <span className="absolute inset-x-[10%] h-1 animate-sweep rounded-full bg-sun" />
  </span>
)

function Camera({ onCode, onSearch }: { onCode: (value: string) => void; onSearch: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<ScannerState>('opening')
  const [attempt, setAttempt] = useState(0)
  const handle = useRef(onCode)
  handle.current = onCode
  useEffect(() => startScanner(video.current!, (code) => handle.current(code), setState), [attempt])

  const problem = state === 'opening' || state === 'ready' ? null : text.attend.camera[state]
  return (
    <div className="relative h-[min(52dvh,36rem,calc(100vw-2rem))] w-full overflow-hidden rounded-[2rem] bg-shade text-white">
      <video ref={video} muted playsInline aria-label={text.attend.cameraLabel} className={`size-full object-cover ${state === 'ready' ? '' : 'invisible'}`} />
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
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
          {state === 'ready' && <Aim />}
          <p className="relative text-center font-display text-lg leading-tight font-bold drop-shadow-[0_1px_3px_rgb(0_0_0/0.9)]">
            {state === 'ready' ? text.attend.aim : text.attend.cameraOpening}
          </p>
        </div>
      )}
    </div>
  )
}

interface Props {
  service: ServiceTime
  banner: ReactNode
  present: ListedKid[]
  /** AB-13 dan AB-14 */
  notices: (kidId: string) => ReactNode
  onCode: (value: string) => void
  onSearch: () => void
}

export function ScanPanel({ service, banner, present, notices, onCode, onSearch }: Props) {
  const last = present[0]
  return (
    <div className="space-y-4">
      <Camera onCode={onCode} onSearch={onSearch} />
      <div className="min-h-28">
        {banner ??
          (last ? (
            <div className="card p-4">
              <h2 className="mb-1 text-lg text-muted">{text.attend.latest}</h2>
              <KidLine item={last} service={service} />
              <div className="mt-3 empty:hidden">{notices(last.kidId)}</div>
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
        <button type="button" className={`${QUIET} justify-center`} onClick={() => waiting && onCode(waiting.id)}>{text.attend.demoCard}</button>
        <button type="button" className={`${QUIET} justify-center`} onClick={() => last && onCode(last.kidId)}>{text.attend.demoSame}</button>
        <button type="button" className={`${QUIET} justify-center`} onClick={() => onCode('bukan-kartu')}>{text.attend.demoUnknown}</button>
      </div>
    </section>
  )
}
