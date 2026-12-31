// Boneka yang disusun bersama, untuk layar masuk dan keadaan kosong.
import { useId } from 'react'
import { picture, type PuppetName } from './Puppet'

/** y adalah tepi yang memotong boneka. Sebagian kecil gambarnya berada di bawah tepi itu. */
const Hand = ({ puppet, happy = false, x, y, size }: { puppet: PuppetName; happy?: boolean; x: number; y: number; size: number }) => (
  <image href={picture(happy ? `${puppet}-happy` : puppet)} x={x - size / 2} y={y - size * 0.865} width={size} height={size} className={`move-${puppet}`} />
)

/** Mengintip dari balik lembar di bawahnya, jadi pasang tepat di tepi atas lembar. */
export const Peekers = ({ className }: { className?: string }) => (
  <svg viewBox="-4 0 292 96" className={`puppet-group ${className ?? ''}`} aria-hidden="true">
    <Hand puppet="curls" x={44} y={98} size={102} />
    <Hand puppet="glasses" x={236} y={98} size={102} />
    <Hand puppet="buns" x={107} y={96} size={106} />
    <Hand puppet="quiff" happy x={174} y={96} size={106} />
  </svg>
)

/** Yang di tepi melambai ke arah luar, supaya tangannya tidak menutupi wajah di sebelahnya. */
const Trio = ({ y, happy }: { y: number; happy?: boolean }) => (
  <>
    <Hand puppet="curls" happy={happy} x={50} y={y} size={100} />
    <Hand puppet="glasses" happy={happy} x={170} y={y} size={100} />
    <Hand puppet="headband" happy={happy} x={110} y={y} size={112} />
  </>
)

/** Tiga boneka di dalam kotak, untuk keadaan kosong. Hanya bajunya yang terpotong tepi bawah kotak, kepala dan tangannya utuh. */
export function KidTrio({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 220 116" className={`puppet-group ${className ?? ''}`} aria-hidden="true">
      <clipPath id={id}>
        <path d="M-30 -30H250V92H214V94A22 22 0 0 1 192 116H28A22 22 0 0 1 6 94V92H-30Z" />
      </clipPath>
      <rect x={6} y={50} width={208} height={66} rx={22} fill="var(--primary-soft)" />
      <g clipPath={`url(#${id})`}>
        <Trio y={116} />
      </g>
    </svg>
  )
}

/** Tiga boneka menyambut dari balik lembar di bawahnya. */
export const Greeters = ({ mood = 'happy', className }: { mood?: 'open' | 'happy'; className?: string }) => (
  <svg viewBox="0 0 220 104" className={`puppet-group ${className ?? ''}`} aria-hidden="true">
    <Trio y={102} happy={mood === 'happy'} />
  </svg>
)

/** Satu boneka yang bertanya, dengan gelembung bicara di sampingnya. */
export const Asker = ({ puppet, className }: { puppet: PuppetName; className?: string }) => (
  <svg viewBox="0 0 100 88" className={`puppet-group ${className ?? ''}`} aria-hidden="true">
    <Hand puppet={puppet} x={50} y={88} size={100} />
  </svg>
)

const PAPER = ['var(--sun)', 'var(--pink)', 'var(--cyan)', 'var(--orange-deep)', 'var(--blue-deep)', '#fff']
/** Letaknya dihitung dari urutan, jadi selalu tersebar rata. */
export const Confetti = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => (
      <span
        key={i}
        className="absolute top-0 animate-confetti rounded-sm"
        style={{
          left: `${(i * 37) % 100}%`,
          width: 8 + (i % 3) * 3,
          height: 14 - (i % 4) * 2,
          background: PAPER[i % PAPER.length],
          animationDelay: `${(i * 293) % 3600}ms`,
          animationDuration: `${3000 + ((i * 431) % 1600)}ms`,
          ['--spin' as string]: `${(i % 2 ? 1 : -1) * (320 + ((i * 71) % 400))}deg`,
        }}
      />
    ))}
  </div>
)
