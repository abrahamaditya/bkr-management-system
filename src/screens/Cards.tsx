import { Check, Printer, Wallet } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { ErrorNote } from '../components/form'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { LinkRow, RowArrow, Rows } from '../components/rows'
import { Avatar, Button, QUIET, Tabs } from '../components/ui'
import type { CardBatchSummary, CardOverview, WaitingCard } from '../data/api'
import { useCards } from '../data/cards'
import { useAction, useData } from '../data/provider'
import { ageOn } from '../domain/age'
import type { FilterField, SortOption } from '../domain/filter'
import { matchesSearch } from '../domain/kid'
import { blockedBy, columnNames, NOT_YET_SORTS, notYetFields, WAITING_SORTS, waitingFields } from '../domain/lists'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { ageText, text } from '../text/id'

const VIEWS = ['belum', 'batch'] as const
const MoneyLink = (
  <Link to="/kartu/uang" className={QUIET}>
    <Wallet size={20} strokeWidth={2.6} aria-hidden="true" className="max-sm:hidden" />
    {text.cards.payments.title}
  </Link>
)

/** KR-3 sampai KR-7, hanya di MDL. */
export function Cards() {
  const query = useCards()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.find((id) => id === params.get('tampil')) ?? null
  const show = (id: (typeof VIEWS)[number] | null) => setParams(id ? { tampil: id } : {}, { replace: true })
  const start = useStart()
  const canStart = query.data && readyIn(query.data).length > 0 && !printingIn(query.data)
  return (
    <Page title={text.cards.title} pair={canStart} actions={<>{MoneyLink}{canStart && <StartButton cards={query.data} start={start} />}</>}>
      <Loaded query={query}>
        {(cards) => {
          const notYet = cards.waiting.filter((kid) => !kid.ready)
          return (
            <>
              <div>
                <Tabs
                  label={text.cards.lists}
                  items={[
                    { title: text.cards.batch(cards.nextNumber), count: cards.waiting.length - notYet.length, active: view === null, onClick: () => show(null) },
                    { title: text.cards.notYet, count: notYet.length, active: view === 'belum', onClick: () => show('belum') },
                    { title: text.cards.batches, count: cards.batches.length, active: view === 'batch', onClick: () => show('batch') },
                  ]}
                />
              </div>
              <ErrorNote error={start.error} className="mt-6" />
              {view === null && <NextBatch cards={cards} />}
              {view === 'belum' && <NotYet key="belum" kids={notYet} cards={cards} />}
              {view === 'batch' && <Batches batches={cards.batches} />}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

/** KR-5: isinya otomatis. Petugas hanya memulai dan menyelesaikan cetaknya, satu batch dulu sampai selesai. */
const useStart = () => useAction((api, kids: number) => api.startBatch(kids))
const readyIn = (cards: CardOverview) => cards.waiting.filter((kid) => kid.ready)
const printingIn = (cards: CardOverview) => cards.batches.find((batch) => !batch.printedAt)

function StartButton({ cards, start }: { cards: CardOverview; start: ReturnType<typeof useStart> }) {
  const toast = useToast()
  const navigate = useNavigate()
  return (
    <Button
      className="max-sm:px-3 max-sm:text-base"
      disabled={start.isPending}
      onClick={() =>
        start.mutate(readyIn(cards).length, {
          onSuccess: (id) => {
            toast(text.cards.started(cards.nextNumber))
            void navigate(`/kartu/${id}`)
          },
        })
      }
    >
      <Printer size={20} strokeWidth={2.8} aria-hidden="true" className="max-sm:hidden" />
      {text.cards.start(cards.nextNumber)}
    </Button>
  )
}

const Empty = ({ title, note }: { title: string; note?: string }) => (
  <div className="flex flex-col items-center py-14 text-center">
    <KidTrio className="w-52" />
    <h2 className="mt-4 text-2xl">{title}</h2>
    {note && <p className="mt-2 max-w-sm leading-snug text-muted">{note}</p>}
  </div>
)

function Batches({ batches }: { batches: CardBatchSummary[] }) {
  if (batches.length === 0) return <Empty title={text.cards.noBatches} />
  return (
    <div className="mt-6">
      <Rows>{batches.map((batch) => <li key={batch.id}><BatchLink batch={batch} /></li>)}</Rows>
    </div>
  )
}

function BatchLink({ batch }: { batch: CardBatchSummary }) {
  const dateOf = (instant: string) => formatMediumDate(jakartaDate(new Date(instant)))
  return (
    <Link to={`/kartu/${batch.id}`} className="-mx-2 flex min-h-20 items-center gap-3 rounded-3xl px-2 py-3.5 hover:bg-tile">
      <span className="min-w-0 flex-1 space-y-0.5 text-[0.95rem] leading-snug text-muted lg:grid lg:space-y-0 lg:grid-cols-[1fr_1.5fr_1fr] lg:items-center lg:gap-6">
        <span className="block row-title text-ink">{text.cards.batch(batch.number)}</span>
        {batch.printedAt ? (
          <span className="block">{text.cards.printed(dateOf(batch.printedAt))}</span>
        ) : (
          <span className="block font-bold text-warn">{text.cards.printingSince(dateOf(batch.createdAt))}</span>
        )}
        <span className="block">{batch.printedAt ? text.cards.taken(batch.kids, batch.undelivered) : text.cards.count(batch.kids)}</span>
      </span>
      <RowArrow />
    </Link>
  )
}

function NextBatch({ cards }: { cards: CardOverview }) {
  const { today } = useData()
  const kids = useMemo(() => readyIn(cards), [cards])
  const reprints = kids.some((kid) => kid.reason !== null)
  const fields = useMemo(() => waitingFields(today).filter((field) => reprints || !['jenis', 'bayar', 'tanggal-bayar'].includes(field.key)), [today, reprints])
  const printing = printingIn(cards)
  const note = printing ? text.cards.waitFor(printing.number) : text.cards.nextBody(cards.minDays, cards.ageLimit, formatMediumDate(cards.schoolYear).replace(/ \d+$/, ''))
  return (
    <>
      {printing && (
        <div className="card mt-6 border-warn/50 bg-warn-soft px-5"><BatchLink batch={printing} /></div>
      )}
      {kids.length === 0 ? (
        <Empty title={text.cards.nothing} note={note} />
      ) : (
        <WaitingList kids={kids} fields={fields} sorts={WAITING_SORTS} note={note}>
          {(kid) =>
            kid.reason && kid.paidOn && kid.paidWith ? (
              <span className="font-bold text-warn">{text.cards.paid(text.cards.reasons[kid.reason].toLowerCase(), formatMediumDate(kid.paidOn), text.cards.methods[kid.paidWith])}</span>
            ) : kid.reason ? (
              <span className="font-bold text-warn">{text.cards.paidNothing(text.cards.reasons[kid.reason].toLowerCase())}</span>
            ) : (
              text.cards.came(kid.days)
            )
          }
        </WaitingList>
      )}
    </>
  )
}

/** Daftar yang menunggu kartu, dengan cari dan filter yang sama di kedua tab. */
function WaitingList({ kids, fields, sorts, quick, note, children }: { kids: WaitingCard[]; fields: FilterField<WaitingCard>[]; sorts: SortOption<WaitingCard>[]; quick?: string; note: string; children: (kid: WaitingCard) => ReactNode }) {
  const { today } = useData()
  const tools = useList(kids, { fields, sorts, match: matchesSearch })
  return (
    <div className="mt-6">
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} quick={quick} />
      <ListCount tools={tools} count={text.kids.count} note={note} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Rows><Searched query={tools.search}>
          <LongList items={tools.shown}>{(kid) => (
            <LinkRow key={kid.id} to={`/anak/${kid.id}`} lead={<Avatar id={kid.id} name={kid.name} />} title={kid.name} under={<span className="tabular-nums"><Highlight>{kid.id}</Highlight></span>}>
              {ageText(ageOn(kid.birthDate, today))}, {children(kid)}
            </LinkRow>
          )}</LongList>
        </Searched></Rows>
      )}
    </div>
  )
}

/** KR-5: setiap anak disertai yang belum terpenuhi, supaya kakak tahu apa yang harus dibereskan. */
function NotYet({ kids, cards: { minDays, ageLimit, schoolYear } }: { kids: WaitingCard[]; cards: CardOverview }) {
  const { today } = useData()
  const fields = useMemo(() => notYetFields(today, minDays, ageLimit), [today, minDays, ageLimit])
  if (kids.length === 0) return <Empty title={text.cards.nothingLeft} />
  return (
    <WaitingList kids={kids} fields={fields} sorts={NOT_YET_SORTS} quick="alasan" note={text.cards.notYetBody}>
      {(kid) => (
        <>
          {kid.days < minDays ? text.cards.cameOf(kid.days, minDays) : text.cards.came(kid.days)}
          {blockedBy(kid, minDays) === 'umur' ? (
            <span className="block font-bold">{text.cards.tooOld(ageLimit, formatMediumDate(schoolYear))}</span>
          ) : (
            kid.missing.length > 0 && <span className="block font-bold text-warn">{text.cards.unfilled(columnNames(kid.missing))}</span>
          )}
        </>
      )}
    </WaitingList>
  )
}

export const Tick = ({ on }: { on: boolean }) => (
  <span
    aria-hidden="true"
    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full border-[3px] ${on ? 'border-success bg-success text-on-face' : 'border-outline bg-field'}`}
  >
    {on && <Check size={20} strokeWidth={4} />}
  </span>
)
