import { IdCard, Share2, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useToast } from '../components/data'
import { ErrorNote, Toggle } from '../components/form'
import { DateField } from '../components/picker'
import { Button, Chip, keyStyle, Sheet } from '../components/ui'
import type { CardEvent, CardReason, CardReport, KidCard, KidRecord, PaymentMethod } from '../data/api'
import { useKidCard } from '../data/cards'
import { useAction, useData } from '../data/provider'
import { addDays } from '../domain/calendar'
import { CARD_REASONS } from '../domain/lists'
import { rupiah } from '../domain/payments'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { shareFiles } from '../lib/share'
import { staffName, text } from '../text/id'

const METHODS = ['cash', 'transfer'] as const satisfies PaymentMethod[]

/** KR-1, KR-2, KR-4 sampai KR-9, KR-12, dan AN-14 di profil anak. */
export function CardStatus({ kid }: { kid: KidRecord }) {
  const card = useKidCard(kid.id).data
  const [open, setOpen] = useState<'picture' | 'report' | 'cancel' | null>(null)
  const deliver = useAction((api, cardDelivered: boolean) => api.changeKid(kid.id, { cardDelivered }))
  const close = () => setOpen(null)
  return (
    <section aria-label={text.profile.card} className="card p-5">
      <h2 className="text-xl">{text.profile.card}</h2>
      <div className="mt-1 space-y-3">
        {kid.cardPrinted && card?.lastBatch && (
          <p className="text-muted">
            {text.cards.printed(formatMediumDate(jakartaDate(new Date(card.lastBatch.printedAt))))}{' '}
            <Link to={`/kartu/${card.lastBatch.id}`} className="-my-2 inline-block py-2 font-bold text-primary underline underline-offset-4">{text.cards.inBatch(card.lastBatch.number)}</Link>
          </p>
        )}
        {/* KR-2. Kartu yang sudah dilaporkan tidak perlu ditandai lagi. */}
        {kid.cardPrinted && !card?.request && <Toggle label={text.profile.delivered} checked={kid.cardDelivered} onChange={(on) => deliver.mutate(on)} />}
        {!kid.cardPrinted && !card?.printing && <p className="font-bold text-warn">{text.profile.notPrinted}</p>}
        {card && <Waiting card={card} />}
      </div>
      <ErrorNote error={deliver.error} className="mt-3" />
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button tone="plain" className="flex-1 px-4 text-base whitespace-nowrap" onClick={() => setOpen('picture')}>
          <IdCard size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.cards.look}
        </Button>
        {kid.cardPrinted && card && !card.request && (
          <Button tone="plain" className="flex-1 px-4 text-base whitespace-nowrap" onClick={() => setOpen('report')}>
            <TriangleAlert size={18} strokeWidth={2.8} aria-hidden="true" />
            {text.cards.report}
          </Button>
        )}
        {card?.request && !card.printing && (
          <Button tone="plain" className="flex-1 px-4 text-base whitespace-nowrap" onClick={() => setOpen('cancel')}>{text.cards.cancelReport}</Button>
        )}
      </div>
      {card && (card.history.length > 0 || kid.cardPrinted) && <CardHistory events={card.history} />}
      {open === 'picture' && <Picture kid={kid} onClose={close} />}
      {open === 'report' && card && <Report kid={kid} card={card} onClose={close} />}
      {open === 'cancel' && card?.request && <CancelReport kid={kid} reason={card.request} onClose={close} />}
    </section>
  )
}

function Waiting({ card }: { card: KidCard }) {
  if (card.printing)
    return (
      <p className="font-bold text-warn">
        {text.cards.printing}{' '}
        <Link to={`/kartu/${card.printing.id}`} className="underline underline-offset-4">{text.cards.inBatch(card.printing.number)}</Link>
      </p>
    )
  if (card.request) return <p className="font-bold text-warn">{text.cards.reported(text.cards.reasons[card.request], card.nextNumber)}</p>
  if (!card.waiting) return null
  return <p>{card.waiting.ready ? text.cards.joins(card.nextNumber) : text.cards.needs(card.waiting.days, card.minDays)}</p>
}

/** KR-9 */
const CardHistory = ({ events }: { events: CardEvent[] }) => (
  <details className="mt-4 border-t-2 border-line pt-1">
    <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.cards.history}</summary>
    {events.length === 0 && <p className="mt-1 text-muted">{text.cards.noHistory}</p>}
    <ol aria-label={text.cards.history} className="divide-y-2 divide-line">
      {events.map((event) => (
        <li key={event.id} className="py-2.5">
          <p className="font-extrabold">{text.cards.events[event.kind](event.batchNumber)}</p>
          {event.fee !== null && event.paidOn && event.paidWith && (
            <p>{text.cards.payment(rupiah(event.fee), formatMediumDate(event.paidOn), text.cards.methods[event.paidWith])}</p>
          )}
          {event.oldKidId && <p>{text.cards.merged(event.oldKidId)}</p>}
          <p className="text-muted">
            {text.points.by(
              staffName(event.by, event.actorRole),
              formatMediumDate(jakartaDate(new Date(event.at))),
              formatClock(new Date(event.at)),
            )}
          </p>
        </li>
      ))}
    </ol>
  </details>
)

function Choice<T extends string>({ label, options, names, value, missing, onChange }: { label: string; options: readonly T[]; names: Record<T, string>; value: T | null; missing: boolean; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 font-bold">{label}</p>
      <div className="flex flex-wrap gap-2 *:grow *:basis-[40%]">
        {options.map((option) => (
          <Chip key={option} active={value === option} onClick={() => onChange(option)}>{names[option]}</Chip>
        ))}
      </div>
      {missing && <p className="mt-1.5 font-bold text-danger">{text.cards.chooseOne}</p>}
    </div>
  )
}

/** KR-4, KR-7, dan KR-12 */
function Report({ kid, card, onClose }: { kid: KidRecord; card: KidCard; onClose: () => void }) {
  const { today } = useData()
  const toast = useToast()
  const [reason, setReason] = useState<CardReason | null>(null)
  const [paidOn, setPaidOn] = useState(today)
  const [paidWith, setPaidWith] = useState<PaymentMethod | null>(null)
  const [checked, setChecked] = useState(false)
  const report = useAction((api, input: CardReport) => api.reportCard(kid.id, input))
  const free = reason === 'salah_nama'
  const dateError = !paidOn || paidOn > today ? text.cards.paidOnMissing : null
  return (
    <Sheet title={text.cards.reportTitle(kid.name)} onClose={onClose}>
      <form
        noValidate
        className="mt-4 space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          setChecked(true)
          const onSuccess = () => {
            toast(text.cards.sent(card.nextNumber))
            onClose()
          }
          if (free) report.mutate({ reason, paidOn: null, paidWith: null }, { onSuccess })
          else if (reason && paidWith && !dateError) report.mutate({ reason, paidOn, paidWith }, { onSuccess })
        }}
      >
        <Choice label={text.cards.reasonLabel} options={CARD_REASONS} names={text.cards.reasons} value={reason} missing={checked && !reason} onChange={setReason} />
        <p className="flex items-baseline justify-between gap-3 rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn">
          {text.cards.fee}
          <span className="font-display text-xl">{free ? text.cards.free : rupiah(card.fee)}</span>
        </p>
        {free ? (
          <div>
            <p className="font-bold">{text.cards.newName}</p>
            <p className="mt-1 font-display text-2xl leading-tight font-bold">{kid.name}</p>
            <p className="mt-1 text-muted">{text.cards.newNameNote}</p>
            <Link to={`/anak/${kid.id}/ubah`} className="key mt-3 text-base ring-2 ring-line ring-inset" style={keyStyle('plain')}>{text.cards.fixName}</Link>
          </div>
        ) : (
          <>
            <DateField label={text.cards.paidOn} min={addDays(today, -365)} max={today} value={paidOn} onChange={setPaidOn} error={checked ? dateError : null} />
            <Choice label={text.cards.paidWith} options={METHODS} names={text.cards.methods} value={paidWith} missing={checked && !paidWith} onChange={setPaidWith} />
          </>
        )}
        <ErrorNote error={report.error} />
        <div className="grid gap-3">
          <Button type="submit" disabled={report.isPending}>{text.cards.send}</Button>
          <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
        </div>
      </form>
    </Sheet>
  )
}

function CancelReport({ kid, reason, onClose }: { kid: KidRecord; reason: CardReason; onClose: () => void }) {
  const toast = useToast()
  const cancel = useAction((api) => api.cancelCardReport(kid.id))
  return (
    <Sheet title={text.cards.cancelReportTitle} onClose={onClose}>
      <p className="mt-2 text-lg text-muted">{text.cards.cancelReportBody(reason !== 'salah_nama')}</p>
      <ErrorNote error={cancel.error} className="mt-3" />
      <div className="mt-6 grid gap-3">
        <Button
          tone="danger"
          disabled={cancel.isPending}
          onClick={() =>
            cancel.mutate(undefined, {
              onSuccess: () => {
                toast(text.cards.reportCancelled)
                onClose()
              },
            })
          }
        >
          {text.cards.cancelReport}
        </Button>
        <Button tone="plain" onClick={onClose}>{text.back}</Button>
      </div>
    </Sheet>
  )
}

function Picture({ kid, onClose }: { kid: KidRecord; onClose: () => void }) {
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | 'failed' | null>(null)
  useEffect(() => {
    let url: string | null = null
    let closed = false
    void (async () => {
      try {
        const { cardPicture } = await import('../report/cards')
        const blob = await cardPicture(kid)
        if (closed) return
        url = URL.createObjectURL(blob)
        setPicture({ blob, url })
      } catch {
        if (!closed) setPicture('failed')
      }
    })()
    return () => {
      closed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [kid.id, kid.name])
  return (
    <Sheet title={text.cards.pictureTitle(kid.name)} onClose={onClose}>
      <div className="mt-4 flex h-[min(60dvh,26rem)] items-center justify-center">
        {picture === null && <p role="status" className="font-bold text-muted">{text.loading}</p>}
        {picture === 'failed' && <p role="alert" className="font-bold text-danger">{text.cards.failed}</p>}
        {picture && picture !== 'failed' && <img src={picture.url} alt={text.cards.pictureAlt(kid.name, kid.id)} className="h-full rounded-lg shadow-lg" />}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button tone="plain" onClick={onClose}>{text.close}</Button>
        <Button
          disabled={picture === null || picture === 'failed'}
          onClick={() => picture && picture !== 'failed' && void shareFiles([new File([picture.blob], text.cards.file.picture(kid.name), { type: 'image/png' })])}
        >
          <Share2 size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.cards.share}
        </Button>
      </div>
    </Sheet>
  )
}
