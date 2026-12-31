import { Download, Printer, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { ErrorNote, SubHeader } from '../components/form'
import { Blank, Frame } from '../components/Frame'
import { LongList } from '../components/LongList'
import { Rows } from '../components/rows'
import { Avatar, Button, Dismiss, keyStyle, Sheet } from '../components/ui'
import type { CardBatch } from '../data/api'
import { useCardBatch, useDeliver } from '../data/cards'
import { useAction } from '../data/provider'
import { matchesSearch } from '../domain/kid'
import { BATCH_SORTS, batchKidFields } from '../domain/lists'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { saveFile } from '../lib/download'
import { text } from '../text/id'
import { Tick } from './Cards'

const dateOf = (instant: string) => formatMediumDate(jakartaDate(new Date(instant)))

export function CardBatchScreen() {
  const { batchId = '' } = useParams()
  const query = useCardBatch(batchId)
  return (
    <Loaded page query={query}>
      {(batch) =>
        batch ? (
          <Detail batch={batch} />
        ) : (
          <Blank>
            <h1 className="text-2xl leading-tight">{text.cards.notFound}</h1>
            <Link to="/kartu" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
          </Blank>
        )
      }
    </Loaded>
  )
}

function Detail({ batch }: { batch: CardBatch }) {
  return (
    <Frame
      head={
        <SubHeader title={text.cards.batch(batch.number)} fallback="/kartu?tampil=batch">
          <p className="leading-snug text-muted">{batch.printedAt ? text.cards.printed(dateOf(batch.printedAt)) : text.cards.printingSince(dateOf(batch.createdAt))}</p>
        </SubHeader>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <PrintPanel batch={batch} />
        {batch.printedAt ? <Handout batch={batch} /> : <Contents batch={batch} canRemove={batch.kids.length > 1} />}
      </div>
    </Frame>
  )
}

function PrintPanel({ batch }: { batch: CardBatch }) {
  const navigate = useNavigate()
  const toast = useToast()
  /** Banyaknya kartu yang sudah jadi selama filenya disiapkan. */
  const [done, setDone] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState<'printed' | 'cancel' | null>(null)
  const mark = useAction((api, kids: number) => api.markBatchPrinted(batch.id, kids))
  const cancel = useAction((api) => api.cancelBatch(batch.id))
  async function download() {
    setFailed(false)
    setDone(0)
    try {
      const { cardsZip } = await import('../report/cards')
      saveFile(await cardsZip(batch.kids, setDone), text.cards.file.name(batch.number))
    } catch {
      setFailed(true)
    }
    setDone(null)
  }
  return (
    <div className="card min-w-0 divide-y divide-line">
      <section className="p-5 sm:p-6">
        <h2 className="text-lg">{text.cards.printFile}</h2>
        <p className="leading-snug text-muted">{text.cards.fileBody(batch.kids.length)}</p>
        <Button className="mt-4 w-full tabular-nums" tone={batch.printedAt ? 'plain' : 'primary'} disabled={done !== null || batch.kids.length === 0} onClick={() => void download()}>
          <Download size={20} strokeWidth={2.8} aria-hidden="true" />
          {done === null ? text.cards.download : text.cards.making(done, batch.kids.length)}
        </Button>
        <div role="alert">{failed && <p className="mt-3 rounded-3xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{text.cards.failed}</p>}</div>
      </section>
      {!batch.printedAt && (
        <section className="p-5 sm:p-6">
          <h2 className="text-lg">{text.cards.afterPrint}</h2>
          <p className="leading-snug text-muted">{text.cards.afterPrintBody}</p>
          <Button tone="success" className="mt-4 w-full" disabled={batch.kids.length === 0} onClick={() => setAsking('printed')}>
            <Printer size={20} strokeWidth={2.8} aria-hidden="true" />
            {text.cards.markPrinted}
          </Button>
          <button type="button" onClick={() => setAsking('cancel')} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-4 font-bold text-danger">
            <Trash2 size={18} strokeWidth={2.8} aria-hidden="true" />
            {text.cards.cancelBatch}
          </button>
        </section>
      )}
      {asking === 'printed' && (
        <Sheet title={text.cards.printedTitle(batch.kids.length)} onClose={() => setAsking(null)}>
          <p className="mt-2 text-lg text-muted">{text.cards.printedBody(batch.number + 1)}</p>
          <ErrorNote error={mark.error} className="mt-3" />
          <div className="mt-6 grid gap-3">
            <Button
              tone="success"
              disabled={mark.isPending}
              onClick={() =>
                mark.mutate(batch.kids.length, {
                  onSuccess: () => {
                    toast(text.cards.markedPrinted(batch.number))
                    setAsking(null)
                  },
                })
              }
            >
              {text.cards.printedYes}
            </Button>
            <Dismiss onClick={() => setAsking(null)}>{text.cancel}</Dismiss>
          </div>
        </Sheet>
      )}
      {asking === 'cancel' && (
        <Sheet title={text.cards.cancelTitle(batch.number)} onClose={() => setAsking(null)}>
          <p className="mt-2 text-lg text-muted">{text.cards.cancelBody}</p>
          <ErrorNote error={cancel.error} className="mt-3" />
          <div className="mt-6 grid gap-3">
            <Button
              tone="danger"
              disabled={cancel.isPending}
              onClick={() =>
                cancel.mutate(undefined, {
                  onSuccess: () => {
                    toast(text.cards.cancelled(batch.number))
                    void navigate('/kartu', { replace: true })
                  },
                })
              }
            >
              {text.cards.cancelBatch}
            </Button>
            <Dismiss onClick={() => setAsking(null)}>{text.back}</Dismiss>
          </div>
        </Sheet>
      )}
    </div>
  )
}

const KidLink = ({ kid }: { kid: CardBatch['kids'][number] }) => (
  <Link to={`/anak/${kid.id}`} className="flex min-w-0 flex-1 items-center gap-3">
    <Avatar id={kid.id} name={kid.name} />
    <span className="min-w-0">
      <span className="line-clamp-2 row-title"><Highlight>{kid.name}</Highlight></span>
      <span className="block text-[0.95rem] text-muted tabular-nums"><Highlight>{kid.id}</Highlight></span>
      {kid.reason && <span className="block text-sm font-bold text-warn">{text.cards.again(text.cards.reasons[kid.reason])}</span>}
    </span>
  </Link>
)

/** KR-6: selama dicetak, kartu yang gagal masih bisa dikeluarkan. */
function Contents({ batch, canRemove }: { batch: CardBatch; canRemove: boolean }) {
  const remove = useAction((api, kidId: string) => api.removeFromBatch(batch.id, kidId))
  return (
    <section aria-label={text.cards.contents} className="min-w-0">
      <ErrorNote error={remove.error} className="mb-3" />
      <Listing batch={batch}>
        {(kid) => (
          <li key={kid.id} className="flex items-center gap-1 py-2.5 pr-2 pl-4 [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
            <KidLink kid={kid} />
            {canRemove && (
              <button
                type="button"
                aria-label={text.cards.remove(kid.name)}
                disabled={remove.isPending}
                onClick={() => remove.mutate(kid.id)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60 disabled:opacity-45"
              >
                <X size={22} strokeWidth={3} aria-hidden="true" />
              </button>
            )}
          </li>
        )}
      </Listing>
    </section>
  )
}

const HANDOUT = batchKidFields(true)
const CONTENTS = batchKidFields(false)
function Listing({ batch, children }: { batch: CardBatch; children: (kid: CardBatch['kids'][number]) => ReactNode }) {
  const tools = useList(batch.kids, { fields: batch.printedAt ? HANDOUT : CONTENTS, sorts: BATCH_SORTS, match: matchesSearch })
  return (
    <>
      <ListBar tools={tools} count={text.cards.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={text.cards.count} />
      {tools.shown.length === 0 ? <NoMatch tools={tools}>{text.kids.empty}</NoMatch> : <Rows><Searched query={tools.search}><LongList items={tools.shown}>{children}</LongList></Searched></Rows>}
    </>
  )
}

/** KR-2: membagikan kartu satu per satu. */
function Handout({ batch }: { batch: CardBatch }) {
  const deliver = useDeliver(batch.id)
  return (
    <section aria-label={text.cards.contents} className="min-w-0">
      <ErrorNote error={deliver.error} className="mb-3" />
      <Listing batch={batch}>
        {(kid) => (
          <li key={kid.id} className="flex items-center gap-2 py-2 pr-3 pl-4 [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
            <KidLink kid={kid} />
            {kid.replacedBy === null ? (
              <button
                type="button"
                aria-pressed={kid.delivered}
                aria-label={text.cards.takenBy(kid.name)}
                disabled={deliver.isPending && deliver.variables.kidId === kid.id}
                onClick={() => deliver.mutate({ kidId: kid.id, delivered: !kid.delivered })}
                className="flex min-h-13 w-20 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-center text-xs leading-tight font-bold text-muted hover:bg-line/40 disabled:opacity-45"
              >
                <Tick on={kid.delivered} />
                {kid.delivered ? text.profile.delivered : text.cards.notTakenYet}
              </button>
            ) : (
              <p className="w-20 shrink-0 text-center text-xs leading-tight font-bold text-muted">{text.cards.replaced(kid.replacedBy)}</p>
            )}
          </li>
        )}
      </Listing>
    </section>
  )
}
