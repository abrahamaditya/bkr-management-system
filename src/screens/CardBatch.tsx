import { Download, Printer, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { BackButton, ErrorNote } from '../components/form'
import { LongList } from '../components/LongList'
import { Avatar, Button, Chip, keyStyle, Sheet } from '../components/ui'
import type { CardBatch } from '../data/api'
import { useCardBatch, useDeliver } from '../data/cards'
import { useAction } from '../data/provider'
import { PAPER_IDS, sheetCount, type PaperId } from '../domain/card'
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
    <Loaded query={query}>
      {(batch) =>
        batch ? (
          <Detail batch={batch} />
        ) : (
          <div className="px-6 pt-20 text-center">
            <h1 className="text-2xl">{text.cards.notFound}</h1>
            <Link to="/kartu" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
          </div>
        )
      }
    </Loaded>
  )
}

function Detail({ batch }: { batch: CardBatch }) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-[env(safe-area-inset-top)] lg:px-8 lg:pt-6">
      <header className="flex items-center gap-2 py-3">
        <BackButton fallback="/kartu?tampil=batch" />
        <div>
          <h1 className="text-2xl leading-tight lg:text-3xl">{text.cards.batch(batch.number)}</h1>
          <p className="font-bold text-muted">{batch.printedAt ? text.cards.printed(dateOf(batch.printedAt)) : text.cards.printingSince(dateOf(batch.createdAt))}</p>
        </div>
      </header>
      <div className="mt-3 grid gap-4 lg:grid-cols-[22rem_1fr] lg:items-start">
        <PrintPanel batch={batch} />
        {batch.printedAt ? <Handout batch={batch} /> : <Contents batch={batch} canRemove={batch.kids.length > 1} />}
      </div>
    </div>
  )
}

function PrintPanel({ batch }: { batch: CardBatch }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [paper, setPaper] = useState<PaperId>('a4')
  const [making, setMaking] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [asking, setAsking] = useState<'printed' | 'cancel' | null>(null)
  const mark = useAction((api, kids: number) => api.markBatchPrinted(batch.id, kids))
  const cancel = useAction((api) => api.cancelBatch(batch.id))
  const title = text.cards.batch(batch.number)

  async function download() {
    setMaking('busy')
    try {
      const { cardsPdf } = await import('../report/cards')
      saveFile(await cardsPdf(title, batch.kids, paper), text.cards.file.name(batch.number))
      setMaking('idle')
    } catch {
      setMaking('failed')
    }
  }
  return (
    <div className="grid gap-4">
      <section className="card p-5">
        <h2 className="text-xl">{text.cards.printFile}</h2>
        <div role="group" aria-label={text.cards.paper} className="mt-3 flex flex-wrap gap-2">
          {PAPER_IDS.map((id) => (
            <Chip key={id} active={paper === id} onClick={() => setPaper(id)}>{text.cards.papers[id]}</Chip>
          ))}
        </div>
        <p className="mt-3 font-bold">{paper === 'kartu' ? text.cards.pages(batch.kids.length) : text.cards.sheets(batch.kids.length, sheetCount(batch.kids.length, paper))}</p>
        <p className="text-muted">{paper === 'kartu' ? text.cards.sizeNote : text.cards.scaleNote}</p>
        <Button className="mt-4 w-full" tone={batch.printedAt ? 'plain' : 'primary'} disabled={making === 'busy' || batch.kids.length === 0} onClick={() => void download()}>
          <Download size={20} strokeWidth={2.8} aria-hidden="true" />
          {making === 'busy' ? text.cards.making : text.cards.download}
        </Button>
        <div role="alert">{making === 'failed' && <p className="mt-3 rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{text.cards.failed}</p>}</div>
      </section>
      {!batch.printedAt && (
        <section className="card p-5">
          <h2 className="text-xl">{text.cards.afterPrint}</h2>
          <p className="mt-1 text-muted">{text.cards.afterPrintBody}</p>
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
            <Button tone="plain" onClick={() => setAsking(null)}>{text.cancel}</Button>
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
            <Button tone="plain" onClick={() => setAsking(null)}>{text.back}</Button>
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
      <span className="line-clamp-2 text-lg leading-tight font-extrabold">{kid.name}</span>
      <span className="block text-[0.95rem] font-semibold tracking-wide text-muted tabular-nums">{kid.id}</span>
      {kid.reason && <span className="block text-sm font-bold text-warn">{text.cards.again(text.cards.reasons[kid.reason])}</span>}
    </span>
  </Link>
)

/** KR-6: selama dicetak, kartu yang gagal masih bisa dikeluarkan. */
function Contents({ batch, canRemove }: { batch: CardBatch; canRemove: boolean }) {
  const remove = useAction((api, kidId: string) => api.removeFromBatch(batch.id, kidId))
  return (
    <section aria-label={text.cards.contents}>
      <ErrorNote error={remove.error} className="mb-3" />
      <Listing batch={batch}>
        {(kid) => (
          <li key={kid.id} className="card flex items-center gap-1 py-3 pr-2 pl-4 [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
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
      <ListBar tools={tools} count={text.cards.count} search={text.kids.searchLabel} quick={batch.printedAt ? 'status' : 'jenis'} />
      <ListCount tools={tools} count={text.cards.count} />
      {tools.shown.length === 0 && <NoMatch tools={tools}>{text.kids.empty}</NoMatch>}
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"><LongList items={tools.shown}>{children}</LongList></ul>
    </>
  )
}

/** KR-2: membagikan kartu satu per satu. */
function Handout({ batch }: { batch: CardBatch }) {
  const deliver = useDeliver(batch.id)
  return (
    <section aria-label={text.cards.contents}>
      <ErrorNote error={deliver.error} className="mb-3" />
      <Listing batch={batch}>
        {(kid) => (
          <li key={kid.id} className="card flex items-center gap-2 py-3 pr-3 pl-4 [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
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
