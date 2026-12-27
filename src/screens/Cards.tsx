import { Check, ChevronRight, Printer, Wallet } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { ErrorNote } from '../components/form'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { Avatar, Button, CountTabs, keyStyle } from '../components/ui'
import type { CardBatchSummary, CardOverview, WaitingCard } from '../data/api'
import { useCards } from '../data/cards'
import { useAction, useData } from '../data/provider'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { WAITING_SORTS, waitingFields } from '../domain/lists'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { ageText, text } from '../text/id'

const VIEWS = ['belum', 'batch'] as const
const MoneyLink = (
  <Link to="/kartu/uang" className="key px-3 text-[0.9375rem] whitespace-nowrap sm:px-4 sm:text-base" style={keyStyle('plain')}>
    <Wallet size={20} strokeWidth={2.8} aria-hidden="true" className="max-sm:hidden" />
    {text.cards.payments.title}
  </Link>
)

/** KR-3 sampai KR-7, hanya di MDL. */
export function Cards() {
  const query = useCards()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.find((id) => id === params.get('tampil')) ?? null
  const show = (id: (typeof VIEWS)[number] | null) => setParams(id ? { tampil: id } : {}, { replace: true })
  return (
    <Page title={text.cards.title} actions={MoneyLink}>
      <Loaded query={query}>
        {(cards) => {
          const below = cards.waiting.filter((kid) => !kid.ready)
          return (
            <>
              <div className="mt-2">
                <CountTabs
                  label={text.cards.lists}
                  items={[
                    { title: text.cards.batch(cards.nextNumber), count: cards.waiting.length - below.length, active: view === null, onClick: () => show(null) },
                    { title: text.cards.below(cards.minDays), count: below.length, active: view === 'belum', onClick: () => show('belum') },
                    { title: text.cards.batches, count: cards.batches.length, active: view === 'batch', onClick: () => show('batch') },
                  ]}
                />
              </div>
              {view === null && <NextBatch cards={cards} />}
              {view === 'belum' && <Below key="belum" kids={below} minDays={cards.minDays} />}
              {view === 'batch' && <Batches batches={cards.batches} />}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

const Empty = ({ title }: { title: string }) => (
  <div className="flex flex-col items-center py-14 text-center">
    <KidTrio className="w-52" />
    <h2 className="mt-4 text-2xl">{title}</h2>
  </div>
)

const GRID = 'mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3'

function Batches({ batches }: { batches: CardBatchSummary[] }) {
  if (batches.length === 0) return <Empty title={text.cards.noBatches} />
  return (
    <ul className={GRID}>
      {batches.map((batch) => (
        <li key={batch.id}>
          <BatchLink batch={batch} />
        </li>
      ))}
    </ul>
  )
}

function BatchLink({ batch }: { batch: CardBatchSummary }) {
  const dateOf = (instant: string) => formatMediumDate(jakartaDate(new Date(instant)))
  return (
    <Link to={`/kartu/${batch.id}`} className={`card flex h-full items-center gap-3 px-5 py-4 hover:border-primary/50 ${batch.printedAt ? '' : 'border-warn bg-warn-soft'}`}>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-bold">{text.cards.batch(batch.number)}</span>
        {batch.printedAt ? (
          <span className="block text-muted">{text.cards.printed(dateOf(batch.printedAt))}</span>
        ) : (
          <span className="block font-bold text-warn">{text.cards.printingSince(dateOf(batch.createdAt))}</span>
        )}
        <span className="block font-bold">{batch.printedAt ? text.cards.taken(batch.kids, batch.undelivered) : text.cards.count(batch.kids)}</span>
      </span>
      <ChevronRight size={22} strokeWidth={3} aria-hidden="true" className="text-muted" />
    </Link>
  )
}

/** KR-5: isinya otomatis. Petugas hanya memulai dan menyelesaikan cetaknya. */
function NextBatch({ cards }: { cards: CardOverview }) {
  const toast = useToast()
  const navigate = useNavigate()
  const start = useAction((api, kids: number) => api.startBatch(kids))
  const kids = useMemo(() => cards.waiting.filter((kid) => kid.ready), [cards])
  const printing = cards.batches.find((batch) => !batch.printedAt)
  return (
    <>
      {printing && (
        <div className="mt-4">
          <BatchLink batch={printing} />
        </div>
      )}
      <section aria-label={text.cards.batch(cards.nextNumber)} className="card mt-4 p-5">
        <h2 className="text-xl">{text.cards.batch(cards.nextNumber)}</h2>
        <p className="mt-1 text-muted">{text.cards.nextBody(cards.minDays)}</p>
        <Button
          className="mt-4 w-full sm:w-auto"
          disabled={kids.length === 0 || Boolean(printing) || start.isPending}
          onClick={() =>
            start.mutate(kids.length, {
              onSuccess: (id) => {
                toast(text.cards.started(cards.nextNumber))
                void navigate(`/kartu/${id}`)
              },
            })
          }
        >
          <Printer size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.cards.start(kids.length)}
        </Button>
        {printing && <p className="mt-3 font-bold text-warn">{text.cards.waitFor(printing.number)}</p>}
        <ErrorNote error={start.error} className="mt-3" />
      </section>
      {kids.length === 0 ? (
        <Empty title={text.cards.nothing} />
      ) : (
        <WaitingList kids={kids}>
          {(kid) =>
            kid.reason && kid.paidOn && kid.paidWith ? (
              <span className="text-warn">{text.cards.paid(text.cards.reasons[kid.reason], formatMediumDate(kid.paidOn), text.cards.methods[kid.paidWith])}</span>
            ) : kid.reason ? (
              <span className="text-warn">{text.cards.paidNothing(text.cards.reasons[kid.reason])}</span>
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
function WaitingList({ kids, children }: { kids: WaitingCard[]; children: (kid: WaitingCard) => ReactNode }) {
  const { today } = useData()
  // Di bawah batas hadir belum ada yang pernah punya kartu, jadi tidak ada jenis cetak dan pembayaran.
  const reprints = kids.some((kid) => kid.reason !== null)
  const fields = useMemo(() => waitingFields(today).filter((field) => reprints || !['jenis', 'bayar', 'tanggal-bayar'].includes(field.key)), [today, reprints])
  const tools = useList(kids, { fields, sorts: WAITING_SORTS, match: matchesSearch })
  return (
    <div className="mt-4">
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} quick={reprints ? 'jenis' : 'umur'} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{text.kids.empty}</NoMatch>}
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <LongList items={tools.shown}>{(kid) => <WaitingRow key={kid.id} kid={kid}>{children(kid)}</WaitingRow>}</LongList>
      </ul>
    </div>
  )
}

function Below({ kids, minDays }: { kids: WaitingCard[]; minDays: number }) {
  if (kids.length === 0) return <Empty title={text.cards.nothingBelow} />
  return (
    <>
      <p className="mt-4 text-muted">{text.cards.belowBody(minDays)}</p>
      <WaitingList kids={kids}>{(kid) => text.cards.cameOf(kid.days, minDays)}</WaitingList>
    </>
  )
}

function WaitingRow({ kid, children }: { kid: WaitingCard; children: ReactNode }) {
  const { today } = useData()
  return (
    <li className="[contain-intrinsic-size:auto_6rem] [content-visibility:auto]">
      <Link to={`/anak/${kid.id}`} className="card flex h-full items-center gap-3 px-4 py-3 hover:border-primary/50">
        <Avatar id={kid.id} name={kid.name} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg leading-tight font-extrabold">{kid.name}</span>
          <span className="block text-[0.95rem] font-semibold text-muted">{ageText(ageOn(kid.birthDate, today))}</span>
          <span className="block text-sm font-bold">{children}</span>
        </span>
        <ChevronRight size={22} strokeWidth={3} className="text-muted" aria-hidden="true" />
      </Link>
    </li>
  )
}

export const Tick = ({ on }: { on: boolean }) => (
  <span
    aria-hidden="true"
    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full border-[3px] ${on ? 'border-success bg-success text-on-face' : 'border-line'}`}
  >
    {on && <Check size={20} strokeWidth={4} />}
  </span>
)
