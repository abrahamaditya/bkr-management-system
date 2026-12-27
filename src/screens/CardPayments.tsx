import { ChevronDown } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { BackButton } from '../components/form'
import { LongList } from '../components/LongList'
import type { CardPayment } from '../data/api'
import { useCardPayments } from '../data/cards'
import { matchesSearch } from '../domain/kid'
import { PAYMENT_SORTS, paymentFields } from '../domain/lists'
import { byBatch, rupiah, totalsOf } from '../domain/payments'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { staffName, text } from '../text/id'

const copy = text.cards.payments

/** KR-13 */
export function CardPayments() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[env(safe-area-inset-top)] lg:px-8 lg:pt-6">
      <header className="flex items-center gap-2 py-3">
        <BackButton fallback="/kartu" />
        <h1 className="text-2xl leading-tight lg:text-3xl">{copy.title}</h1>
      </header>
      <Loaded query={useCardPayments()}>{(payments) => (payments.length === 0 ? <None /> : <Recap payments={payments} />)}</Loaded>
    </div>
  )
}

const None = () => (
  <div className="flex flex-col items-center py-12 text-center">
    <KidTrio className="w-52" />
    <h2 className="mt-4 text-2xl leading-tight">{copy.none}</h2>
    <p className="mt-1 max-w-sm text-lg text-muted">{copy.noneBody}</p>
  </div>
)

const matches = ({ kidId, name }: CardPayment, query: string) => matchesSearch({ id: kidId ?? '', name: name ?? copy.gone }, query)

function Recap({ payments }: { payments: CardPayment[] }) {
  const fields = useMemo(() => paymentFields(payments), [payments])
  const tools = useList(payments, { fields, sorts: PAYMENT_SORTS, match: matches })
  const { shown } = tools
  const batches = useMemo(() => byBatch(shown), [shown])
  const totals = totalsOf(shown)
  const searching = tools.active > 0 || tools.query !== ''
  const stats: [string, number][] = [[copy.total, totals.total], [text.cards.methods.cash, totals.cash], [text.cards.methods.transfer, totals.transfer]]
  return (
    <>
      <ListBar tools={tools} count={copy.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={copy.count} />
      {shown.length === 0 ? (
        <NoMatch tools={tools}>{copy.noMatch}</NoMatch>
      ) : (
        <>
          <dl aria-label={copy.totals} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {stats.map(([label, amount], i) => (
              <div key={label} className={`card flex flex-col-reverse justify-end px-4 py-3 ${i === 0 ? 'max-sm:col-span-2' : ''}`}>
                <dt className="leading-tight font-semibold text-muted">{label}</dt>
                <dd className={`font-display leading-tight font-bold tabular-nums ${i === 0 ? 'text-3xl' : 'text-2xl sm:text-3xl'}`}>{rupiah(amount)}</dd>
              </div>
            ))}
          </dl>
          {totals.cancelled > 0 && <p className="mt-3 text-muted">{copy.excluded(totals.cancelled)}</p>}
          <div className="mt-4 grid gap-3">
            <LongList items={batches} step={12} edge="div">
              {(group) => <Batch key={group.batch?.number ?? 0} {...group} open={searching || group === batches[0]} />}
            </LongList>
          </div>
        </>
      )}
    </>
  )
}

function Batch({ batch, payments, open }: { batch: CardPayment['batch']; payments: CardPayment[]; open: boolean }) {
  const { total, cash, transfer } = totalsOf(payments)
  const title = batch ? text.cards.batch(batch.number) : copy.noBatchTitle
  return (
    <details open={open} className="card group overflow-hidden">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg leading-tight">{title}</h2>
            <p className="font-display text-xl leading-tight font-bold tabular-nums">{rupiah(total)}</p>
          </div>
          {batch && (
            <p className={batch.printedAt ? 'text-muted' : 'font-bold text-warn'}>
              {batch.printedAt ? text.cards.printed(formatMediumDate(jakartaDate(new Date(batch.printedAt)))) : batch.started ? text.cards.printing : copy.waiting}
            </p>
          )}
          <p className="text-muted">{copy.split(rupiah(cash), rupiah(transfer))}</p>
        </div>
        <ChevronDown size={24} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <ul aria-label={title} className="divide-y-2 divide-line border-t-2 border-line px-5">
        {payments.map((payment) => <Payment key={payment.id} payment={payment} />)}
      </ul>
    </details>
  )
}

function Payment({ payment: { kidId, name, reason, fee, paidOn, paidWith, recordedAt, by, actorRole, cancelled } }: { payment: CardPayment }) {
  const recorded = new Date(recordedAt)
  return (
    <li className="py-3">
      <div className="-my-1.5 flex min-h-11 items-center justify-between gap-3">
        {kidId ? (
          <Link to={`/anak/${kidId}`} className="flex min-h-11 min-w-0 items-center text-lg leading-tight font-extrabold underline-offset-4 hover:underline">{name}</Link>
        ) : (
          <p className="text-lg leading-tight font-extrabold text-muted">{copy.gone}</p>
        )}
        <p className={`shrink-0 font-display text-lg font-bold tabular-nums ${cancelled ? 'text-muted line-through' : ''}`}>{rupiah(fee)}</p>
      </div>
      <p className="font-bold">{text.cards.reasons[reason]}</p>
      <p>{copy.paid(formatMediumDate(paidOn), text.cards.methods[paidWith])}</p>
      <p className="text-muted">{copy.recorded(text.points.by(staffName(by, actorRole), formatMediumDate(jakartaDate(recorded)), formatClock(recorded)))}</p>
      {cancelled && <p className="font-bold text-danger">{copy.cancelled}</p>}
    </li>
  )
}
