import { useEffect, useState, type ReactNode } from 'react'
import { text } from '../text/id'
import { picture } from './Puppet'
import { Trouble } from './Trouble'

export const Notice = ({ title, body, children }: { title: string; body: string; children?: ReactNode }) => (
  <main className="grid min-h-dvh place-items-center px-5 py-8">
    <Trouble title={title} body={body}>{children}</Trouble>
  </main>
)

const SLOW_MS = 8000
/** true kalau yang ditunggu lebih lama dari biasanya. */
export function useSlow() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return slow
}

/** Lanjutan layar pembuka di index.html, dengan gaya dari sana. Gerakannya diteruskan, jadi pergantiannya tidak terlihat. */
export const Opening = () => (
  <main
    className="opening"
    aria-busy="true"
    ref={(screen) => screen?.getAnimations?.({ subtree: true }).forEach((move) => { move.startTime = 0 })}
  >
    <img alt="" src={picture('curls')} />
    <div>
      <svg aria-hidden="true">
        <rect width="100%" height="100%" rx="17" pathLength="180" />
      </svg>
      <p role="status">{useSlow() ? text.login.openingSlow : text.login.opening}</p>
    </div>
  </main>
)
