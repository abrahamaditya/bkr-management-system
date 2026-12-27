import { useQueryClient } from '@tanstack/react-query'
import { CloudOff } from 'lucide-react'
import { useState } from 'react'
import type { KidSummary, Service } from '../data/api'
import { useSender } from '../data/attendance'
import { removeUnsent, useStuck, useUnsent } from '../data/outbox'
import { useData, useKids } from '../data/provider'
import { formatClock } from '../domain/time'
import { errorText, text } from '../text/id'
import { Button, Sheet } from './ui'

const STRIP = 'flex flex-wrap items-center justify-center gap-x-3 px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-center font-bold'

/** Satu baris di atas semua layar: absen yang belum terkirim, atau umur data saat tidak tersambung. */
export function ConnectionStrip() {
  const { offlineSince } = useData()
  const { waiting, refused } = useStuck()
  const [open, setOpen] = useState(false)
  if (waiting.length + refused.length > 0)
    return (
      <>
        <div className={`${STRIP} ${refused.length > 0 ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>
          <CloudOff size={20} strokeWidth={2.8} aria-hidden="true" />
          <p role="status">{refused.length > 0 ? text.unsent.refused(refused.length) : text.unsent.waiting(waiting.length)}</p>
          <button type="button" className="min-h-11 px-1 underline underline-offset-4" onClick={() => setOpen(true)}>
            {text.unsent.open}
          </button>
        </div>
        {open && <UnsentSheet onClose={() => setOpen(false)} />}
      </>
    )
  return (
    offlineSince && (
      <p role="status" className={`${STRIP} bg-warn-soft text-warn`}>
        {text.offline(formatClock(offlineSince))}
      </p>
    )
  )
}

function UnsentSheet({ onClose }: { onClose: () => void }) {
  const list = useUnsent()
  const sender = useSender()
  const queries = useQueryClient()
  const { currentScope } = useData()
  const kids = useKids(currentScope).data
  const services = [
    ...queries.getQueriesData<{ service: Service } | null>({ queryKey: ['attendance'] }).map(([, data]) => data?.service),
    ...queries.getQueriesData<{ services: Service[] }>({ queryKey: ['today'] }).flatMap(([, data]) => data?.services ?? []),
    ...queries.getQueriesData<Service[]>({ queryKey: ['services'] }).flatMap(([, data]) => data ?? []),
  ]
  const nameOf = (kidId: string) => kids?.find((kid: KidSummary) => kid.id === kidId)?.name ?? kidId
  return (
    <Sheet title={text.unsent.title} onClose={onClose}>
      <p className="mt-2 text-lg text-muted">{list.some((item) => !item.refused) ? text.unsent.body : text.unsent.refusedBody}</p>
      <ul className="mt-4 max-h-[45dvh] divide-y-2 divide-line overflow-y-auto">
        {list.map((item) => {
          const service = services.find((known) => known?.id === item.serviceId)
          return (
            <li key={item.serviceId + item.kidId} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="leading-tight font-extrabold">{nameOf(item.kidId)}</p>
                <p className="text-[0.95rem] font-semibold text-muted">
                  {[service?.name, formatClock(new Date(item.at))].filter(Boolean).join(', ')}
                </p>
                {item.refused && <p className="text-[0.95rem] leading-snug font-bold text-danger">{errorText(item.refused)}</p>}
              </div>
              {item.refused && (
                <Button
                  tone="plain"
                  className="px-4 text-base"
                  aria-label={text.unsent.dismissFor(nameOf(item.kidId))}
                  onClick={() => {
                    removeUnsent(item)
                    if (list.length === 1) onClose()
                  }}
                >
                  {text.unsent.dismiss}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-5 grid gap-3">
        {list.some((item) => !item.refused) && <Button onClick={() => void sender.flush()}>{text.unsent.sendNow}</Button>}
        <Button tone="plain" onClick={onClose}>{text.unsent.close}</Button>
      </div>
    </Sheet>
  )
}
