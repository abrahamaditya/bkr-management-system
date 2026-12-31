import { useQueryClient } from '@tanstack/react-query'
import { Check, CloudOff, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { KidSummary, Service } from '../data/api'
import { useSender } from '../data/attendance'
import { removeUnsent, useStuck, useUnsent } from '../data/outbox'
import { useData, useKids } from '../data/provider'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { errorText, useCut } from '../lib/connection'
import { text } from '../text/id'
import { Button, Dismiss, Sheet } from './ui'

const STRIP = 'flex flex-wrap items-center justify-center gap-x-3 px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-center font-bold'

const copy = text.connection
const BACK_MS = 3000
/** Kabar sebentar begitu tersambung lagi, atau begitu absen yang tertahan terkirim. */
function useReturned(away: boolean) {
  const sender = useSender()
  const sent = useRef(0)
  const wasAway = useRef(false)
  const [news, setNews] = useState<string | null>(null)
  useEffect(
    () => sender.watch((_, result) => {
      if (wasAway.current && result.kind !== 'failed' && result.kind !== 'unknown') sent.current += 1
    }),
    [sender],
  )
  useEffect(() => {
    if (away) {
      wasAway.current = true
      setNews(null)
    } else if (wasAway.current) {
      setNews(sent.current > 0 ? copy.sent(sent.current) : copy.back)
      wasAway.current = false
      sent.current = 0
    }
  }, [away])
  useEffect(() => {
    if (!news) return
    const timer = setTimeout(() => setNews(null), BACK_MS)
    return () => clearTimeout(timer)
  }, [news])
  return news
}

/** Satu baris di atas semua layar: sebab tidak tersambung dengan umur datanya, absen yang belum terkirim, atau kabar tersambung lagi. */
export function ConnectionStrip() {
  const { receivedAt, today } = useData()
  const cut = useCut()
  const { waiting, refused } = useStuck()
  const news = useReturned(cut !== null || waiting.length > 0)
  const [open, setOpen] = useState(false)
  if (waiting.length + refused.length > 0)
    return (
      <>
        <div className={`${STRIP} ${refused.length > 0 ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}>
          <CloudOff size={20} strokeWidth={2.8} aria-hidden="true" />
          <p role="status">{refused.length > 0 ? text.unsent.refused(refused.length) : `${cut ? `${copy[cut].title}. ` : ''}${text.unsent.waiting(waiting.length)}`}</p>
          <button type="button" className="min-h-11 px-1 underline underline-offset-4" onClick={() => setOpen(true)}>
            {text.unsent.open}
          </button>
        </div>
        {open && <UnsentSheet onClose={() => setOpen(false)} />}
      </>
    )
  if (cut) {
    // Halaman yang gagal dimuat sudah menyebut sebabnya sendiri.
    const date = jakartaDate(receivedAt)
    const Icon = cut === 'internet' || cut === 'unreachable' ? WifiOff : CloudOff
    return (
      <div className={`${STRIP} bg-warn-soft text-warn [main:has(.trouble)_&]:hidden`}>
        <Icon size={20} strokeWidth={2.8} aria-hidden="true" />
        <p role="status">
          {copy[cut].title}. {copy.dataFrom(date === today ? copy.clock(formatClock(receivedAt)) : copy.dateClock(formatMediumDate(date), formatClock(receivedAt)))}
        </p>
      </div>
    )
  }
  return (
    news && (
      <div className={`${STRIP} bg-success-soft text-success`}>
        <Check size={20} strokeWidth={3} aria-hidden="true" />
        <p role="status">{news}</p>
      </div>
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
      <ul className="mt-4 max-h-[45dvh] divide-y divide-line overflow-y-auto">
        {list.map((item) => {
          const service = services.find((known) => known?.id === item.serviceId)
          return (
            <li key={item.serviceId + item.kidId} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="leading-tight font-bold">{nameOf(item.kidId)}</p>
                <p className="text-[0.95rem] text-muted">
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
        <Dismiss onClick={onClose}>{text.unsent.close}</Dismiss>
      </div>
    </Sheet>
  )
}
