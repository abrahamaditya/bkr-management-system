import type { CSSProperties, ReactNode } from 'react'
import { POPS, TINTS } from '../config/menu'
import { dotted } from '../domain/time'
import { Puppet } from './Puppet'
import { serviceLook } from './serviceLook'

/**
 * Kartu satu ibadah dengan warna dan bonekanya sendiri. Isinya di dalam kotak putih yang menutupi badan bonekanya. strong untuk yang paling dekat waktunya.
 * puppet dimatikan kalau bonekanya sudah terlihat tepat di atasnya.
 */
export function ServicePanel({ name, strong = false, puppet = true, head, className = '', children }: { name: string; strong?: boolean; puppet?: boolean; head: ReactNode; className?: string; children: ReactNode }) {
  const look = serviceLook(name)
  const [tint, onTint] = TINTS[look.tint]
  return (
    <section
      aria-label={name}
      className={`grid grid-cols-[minmax(0,1fr)] rounded-[1.75rem] p-3 sm:p-4 ${className}`}
      style={{ background: strong ? POPS[look.tint] : tint, '--tint': tint, '--on-tint': onTint } as CSSProperties}
    >
      {puppet && <Puppet {...look} place="panel" className="col-start-1 row-start-1" />}
      <div className={`relative col-start-1 row-start-1 mb-4 flex flex-col justify-center pl-1.5 ${puppet ? 'min-h-16 pr-20' : 'pt-0.5'}`}>{head}</div>
      <div className="relative">{children}</div>
    </section>
  )
}

export const ServiceTitle = ({ time, name }: { time: string; name: string }) => (
  <>
    <p className="font-display text-lg leading-tight font-bold tabular-nums">{dotted(time)}</p>
    <h3 className="text-xl leading-tight">{name}</h3>
  </>
)
