import { Check, IdCard, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useToast } from '../components/data'
import { Felt, type FeltName } from '../components/Felt'
import { ErrorNote, Toggle } from '../components/form'
import { DateField } from '../components/picker'
import { SharePictures } from '../components/SharePictures'
import { Button, Chip, Dismiss, keyStyle, QUIET, Sheet } from '../components/ui'
import type { CardEvent, CardReason, CardReport, KidCard, KidRecord, PaymentMethod } from '../data/api'
import { useKidCard } from '../data/cards'
import { useAction, useData } from '../data/provider'
import { addDays } from '../domain/calendar'
import { CARD_REASONS, blockedBy, columnNames } from '../domain/lists'
import { rupiah } from '../domain/payments'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { staffName, text } from '../text/id'

const METHODS = ['cash', 'transfer'] as const satisfies PaymentMethod[]

/** KR-1, KR-2, KR-4 sampai KR-9, KR-12, dan AN-14 di profil anak. */
export function CardStatus({ kid }: { kid: KidRecord }) {
  const query = useKidCard(kid.id)
  const card = query.data
  const [open, setOpen] = useState<'picture' | 'report' | 'cancel' | null>(null)
  const deliver = useAction((api, cardDelivered: boolean) => api.changeKid(kid.id, { cardDelivered }))
  const close = () => setOpen(null)
  return (
    <section aria-label={text.profile.card} className="card p-5 sm:p-6">
      <h2 className="text-lg">{text.profile.card}</h2>
      {card?.request && <p className="mt-1 font-bold text-warn">{text.cards.reasons[card.request]}</p>}
      {/* Sebelum datanya termuat, tempatnya disiapkan dulu supaya isinya tidak bergeser dan tidak ada status yang keliru. */}
      <CardSteps steps={progress(kid, card)} className={query.isLoading ? 'invisible' : ''} />
      <div className="mt-5 space-y-3 empty:hidden">
        {/* KR-2. Kartu yang sudah dilaporkan tidak perlu ditandai lagi. */}
        {kid.cardPrinted && !card?.request && <Toggle label={text.profile.deliveredField} checked={kid.cardDelivered} onChange={(on) => deliver.mutate(on)} />}
        {card?.waiting && !card.printing && !card.request && <Waiting kidId={kid.id} card={card} waiting={card.waiting} />}
      </div>
      <ErrorNote error={deliver.error} className="mt-3" />
      <div className="mt-5 flex flex-wrap gap-2.5">
        <button type="button" className={QUIET} onClick={() => setOpen('picture')}>
          <IdCard size={20} strokeWidth={2.6} aria-hidden="true" />
          {text.cards.look}
        </button>
        {kid.cardPrinted && card && !card.request && (
          <button type="button" className={QUIET} onClick={() => setOpen('report')}>
            <TriangleAlert size={20} strokeWidth={2.6} aria-hidden="true" />
            {text.cards.report}
          </button>
        )}
        {card?.request && !card.printing && (
          <button type="button" className={QUIET} onClick={() => setOpen('cancel')}>{text.cards.cancelReport}</button>
        )}
      </div>
      {card && (card.history.length > 0 || kid.cardPrinted) && <CardHistory events={card.history} />}
      {open === 'picture' && <Picture kid={kid} onClose={close} />}
      {open === 'report' && card && <Report kid={kid} card={card} onClose={close} />}
      {open === 'cancel' && card?.request && <CancelReport kid={kid} reason={card.request} onClose={close} />}
    </section>
  )
}

/** stuck: ada yang harus dibereskan dulu. */
type Step = { label: ReactNode; date?: string; state: 'done' | 'now' | 'stuck' | 'later' }

/** KR-1, KR-3, dan KR-6: tiga langkah kartu, supaya langsung terlihat sudah sampai mana. */
function progress(kid: KidRecord, card: KidCard | undefined): Step[] {
  const copy = text.cards.steps
  const again = Boolean(card?.request)
  const printed = kid.cardPrinted && !again && !card?.printing
  const batch = card?.printing ?? (printed ? card?.lastBatch : again || card?.waiting?.ready ? { id: null, number: card!.nextNumber } : null)
  const joined = printed || Boolean(batch)
  return [
    joined
      ? {
          state: 'done',
          label: batch ? <>{copy.join} <Link to={batch.id ? `/kartu/${batch.id}` : '/kartu'} className="-my-2 inline-block py-2 whitespace-nowrap text-primary underline underline-offset-4">{text.cards.batch(batch.number)}</Link></> : copy.joined,
        }
      : card?.waiting
        ? { state: 'stuck', label: copy.notJoined }
        : { state: 'later', label: copy.joined },
    printed
      ? { state: 'done', label: copy.printed, date: card?.lastBatch ? formatMediumDate(jakartaDate(new Date(card.lastBatch.printedAt))) : undefined }
      : joined
        ? { state: 'now', label: card?.printing ? copy.printing(again) : copy.waiting(again) }
        : { state: 'later', label: copy.notPrinted },
    printed && kid.cardDelivered ? { state: 'done', label: text.profile.delivered } : { state: printed ? 'now' : 'later', label: text.cards.notTakenYet },
  ]
}

const STEP_LOOK = {
  done: ['bg-success text-on-face', 'text-ink'],
  now: ['border-3 border-primary bg-field text-primary', 'text-ink'],
  stuck: ['border-3 border-warn bg-field text-warn', 'text-warn'],
  later: ['border-2 border-outline bg-field', 'text-muted'],
} as const satisfies Record<Step['state'], readonly [string, string]>

const CardSteps = ({ steps, className }: { steps: Step[]; className: string }) => (
  <ol aria-label={text.cards.steps.label} className={`mt-4 grid max-w-lg grid-cols-3 ${className}`}>
    {steps.map(({ label, date, state }, index) => (
      <li key={index} aria-current={state === 'now' || state === 'stuck' ? 'step' : undefined} className="relative flex min-w-0 flex-col items-center px-1 text-center">
        {index > 0 && <span aria-hidden="true" className={`absolute top-3.5 right-1/2 left-[-50%] mx-5.5 h-1 rounded-full ${steps[index - 1]!.state === 'done' ? 'bg-success' : 'bg-line'}`} />}
        <span aria-hidden="true" className={`flex size-8 items-center justify-center rounded-full ${STEP_LOOK[state][0]}`}>
          {state === 'done' && <Check size={19} strokeWidth={4} />}
          {state === 'now' && <span className="size-3 rounded-full bg-primary" />}
          {state === 'stuck' && <span className="font-display text-lg leading-none font-bold before:content-['!']" />}
        </span>
        <span className={`mt-2 leading-tight font-bold text-balance ${STEP_LOOK[state][1]}`}>{label}</span>
        {date && <span className="mt-0.5 text-sm leading-tight text-balance text-muted">{date}</span>}
      </li>
    ))}
  </ol>
)

/** KR-5 dan KR-14: yang masih harus dibereskan supaya kartunya ikut dicetak. */
function Waiting({ kidId, card, waiting }: { kidId: string; card: KidCard; waiting: NonNullable<KidCard['waiting']> }) {
  const allow = useAction((api, on: boolean) => api.allowCard(kidId, on))
  const copy = text.cards.needs
  const { minDays, ageLimit, schoolYear } = card
  const tooOld = blockedBy(waiting, minDays) === 'umur'
  return (
    <>
      {tooOld ? (
        <Need as="div" icon="cake" title={copy.tooOld} body={text.cards.tooOld(ageLimit, formatMediumDate(schoolYear))} />
      ) : (
        (waiting.days < minDays || waiting.missing.length > 0) && (
          <div>
            <h3 className="text-lg leading-tight">{copy.title}</h3>
            <ul className="mt-1 divide-y divide-line">
              {waiting.days < minDays && (
                <Need icon="calendar-check" title={copy.days(minDays)} body={copy.came(waiting.days)}>
                  <span aria-hidden="true" className="flex gap-1.5">
                    {Array.from({ length: minDays }, (_, i) => <span key={i} className={`size-4 rounded-full ${i < waiting.days ? 'bg-success' : 'border-2 border-outline bg-field'}`} />)}
                  </span>
                </Need>
              )}
              {waiting.missing.length > 0 && (
                <Need icon="pencil" title={copy.fill(columnNames(waiting.missing))}>
                  <Link to={`/anak/${kidId}/ubah`} className={QUIET}>{text.attend.complete}</Link>
                </Need>
              )}
            </ul>
          </div>
        )
      )}
      {waiting.old && <Toggle label={text.cards.printAnyway} body={text.cards.printAnywayBody(Number(schoolYear.slice(0, 4)) + 1)} checked={waiting.allowed} onChange={(on) => allow.mutate(on)} />}
      <ErrorNote error={allow.error} />
    </>
  )
}

/** title: yang harus dilakukan. body: keadaannya sekarang. Di HP sempit tombolnya turun ke bawah teksnya. */
const Need = ({ as: Tag = 'li', icon, title, body, children }: { as?: 'li' | 'div'; icon: FeltName; title: string; body?: string; children?: ReactNode }) => (
  <Tag className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
    <span className="flex min-w-0 flex-[1_1_11rem] items-center gap-3 leading-snug">
      <Felt name={icon} className="size-10" />
      <span className="min-w-0">
        <span className="block font-bold">{title}</span>
        {body && <span className="block text-[0.95rem] text-muted">{body}</span>}
      </span>
    </span>
    {children && <span className="shrink-0 max-[25rem]:ml-13">{children}</span>}
  </Tag>
)

/** KR-9 */
const CardHistory = ({ events }: { events: CardEvent[] }) => (
  <details className="mt-5 border-t border-line pt-2">
    <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.cards.history}</summary>
    {events.length === 0 && <p className="mt-1 text-muted">{text.cards.noHistory}</p>}
    <ol aria-label={text.cards.history} className="divide-y divide-line">
      {events.map((event) => (
        <li key={event.id} className="py-2.5">
          <p className="font-bold">{text.cards.events[event.kind](event.batchNumber)}</p>
          {event.fee !== null && event.paidOn && event.paidWith && (
            <p>{text.cards.payment(rupiah(event.fee), formatMediumDate(event.paidOn), text.cards.methods[event.paidWith])}</p>
          )}
          {event.oldKidId && <p>{text.cards.merged(event.oldKidId)}</p>}
          <p className="text-muted">
            {/* Batch dari Google Sheets hanya punya tanggal. */}
            {event.by === null && event.actorRole === null
              ? formatMediumDate(jakartaDate(new Date(event.at)))
              : text.points.by(staffName(event.by, event.actorRole), formatMediumDate(jakartaDate(new Date(event.at))), formatClock(new Date(event.at)))}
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
        <p className="flex items-baseline justify-between gap-3 rounded-3xl bg-warn-soft px-4 py-3 font-bold text-warn">
          {text.cards.fee}
          <span className="font-display text-xl">{free ? text.cards.free : rupiah(card.fee)}</span>
        </p>
        {free ? (
          <div>
            <p className="font-bold">{text.cards.newName}</p>
            <p className="mt-1 font-display text-2xl leading-tight font-bold">{kid.name}</p>
            <p className="mt-1 text-muted">{text.cards.newNameNote}</p>
            <Link to={`/anak/${kid.id}/ubah`} className="key mt-3 text-base" style={keyStyle('plain')}>{text.cards.fixName}</Link>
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
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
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
        <Dismiss onClick={onClose}>{text.back}</Dismiss>
      </div>
    </Sheet>
  )
}

function Picture({ kid, onClose }: { kid: KidRecord; onClose: () => void }) {
  const [picture, setPicture] = useState<{ file: File; url: string } | 'failed' | null>(null)
  useEffect(() => {
    let url: string | null = null
    let closed = false
    void (async () => {
      try {
        const { cardPicture, fileName } = await import('../report/cards')
        const blob = await cardPicture(kid)
        if (closed) return
        url = URL.createObjectURL(blob)
        setPicture({ file: new File([blob], fileName(kid), { type: 'image/png' }), url })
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
    <Sheet title={text.cards.pictureTitle(kid.name)} cross onClose={onClose}>
      <div className="mt-4 flex h-[min(60dvh,26rem)] items-center justify-center">
        {picture === null && <p role="status" className="font-bold text-muted">{text.loading}</p>}
        {picture === 'failed' && <p role="alert" className="font-bold text-danger">{text.cards.failed}</p>}
        {picture && picture !== 'failed' && <img src={picture.url} alt={text.cards.pictureAlt(kid.name, kid.id)} className="h-full rounded-lg shadow-lg" />}
      </div>
      <SharePictures files={picture && picture !== 'failed' ? [picture.file] : []} />
    </Sheet>
  )
}
