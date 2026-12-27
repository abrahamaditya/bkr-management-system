import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { BackButton } from '../components/form'
import { LongList } from '../components/LongList'
import type { ShepherdChange } from '../data/api'
import { useShepherdHistory } from '../data/flock'
import { movesOf, type ShepherdMove } from '../domain/flock'
import { matchesSearch } from '../domain/kid'
import { SHEPHERD_CHANGE_SORTS, shepherdChangeFields } from '../domain/lists'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { staffName, text } from '../text/id'

const copy = text.flock.history

type Change = Pick<ShepherdChange, 'at' | 'by' | 'actorRole' | 'from' | 'to' | 'cause'>
const titleOf = ({ from, to, cause }: Change) =>
  to === null ? copy.release(from ?? '', cause) : from === null ? copy.start(to, cause === 'digabung') : copy.move(from, to)
function Made({ change: { at, by, actorRole } }: { change: Change }) {
  const time = new Date(at)
  return <p className="text-muted">{text.points.by(staffName(by, actorRole), formatMediumDate(jakartaDate(time)), formatClock(time))}</p>
}

/** GB-8, hanya untuk superadmin. */
export function ShepherdHistory() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[env(safe-area-inset-top)] lg:px-8 lg:pt-6">
      <header className="flex items-center gap-2 py-3">
        <BackButton fallback="/penggembalaan?lihat=semua" />
        <h1 className="text-2xl leading-tight lg:text-3xl">{copy.title}</h1>
      </header>
      <Loaded query={useShepherdHistory(null)}>{(changes) => (changes.length === 0 ? <None /> : <Changes changes={changes} />)}</Loaded>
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

const matches = ({ kidId, name }: ShepherdChange, query: string) => matchesSearch({ id: kidId ?? '', name }, query)

function Changes({ changes }: { changes: ShepherdChange[] }) {
  const fields = useMemo(() => shepherdChangeFields(changes), [changes])
  const tools = useList(changes, { fields, sorts: SHEPHERD_CHANGE_SORTS, match: matches })
  const moves = useMemo(() => movesOf(tools.shown), [tools.shown])
  return (
    <>
      <ListBar tools={tools} count={copy.count} search={text.kids.searchLabel} quick="jenis" />
      <ListCount tools={tools} count={copy.count} />
      {moves.length === 0 && <NoMatch tools={tools}>{copy.noMatch}</NoMatch>}
      <ol aria-label={copy.title} className="grid gap-3">
        <LongList items={moves} step={15}>{(move) => <Move key={move.id} move={move} />}</LongList>
      </ol>
    </>
  )
}

const FIRST = 6
function Move({ move }: { move: ShepherdMove }) {
  const [all, setAll] = useState(false)
  const kids = all ? move.kids : move.kids.slice(0, FIRST)
  return (
    <li className="card px-5 py-4">
      <p className="text-lg leading-tight font-extrabold">{titleOf(move)}</p>
      <Made change={move} />
      {move.kids.length > 1 && <p className="mt-2 font-bold">{copy.kids(move.kids.length)}</p>}
      <ul className="mt-2 flex flex-wrap gap-2">
        {kids.map(({ id, name }) => (
          <li key={id ?? name}>
            {id ? (
              <Link to={`/anak/${id}`} className="inline-block min-h-11 content-center rounded-3xl border-2 border-line px-4 font-bold hover:border-primary/50">{name}</Link>
            ) : (
              <span className="inline-block min-h-11 content-center rounded-3xl bg-canvas px-4 font-bold text-muted">{name}</span>
            )}
          </li>
        ))}
      </ul>
      {kids.length < move.kids.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 min-h-11 font-extrabold text-primary underline-offset-4 hover:underline">{copy.all(move.kids.length)}</button>
      )}
    </li>
  )
}

/** Di profil anak. Diambil setelah dibuka saja. */
export function KidShepherdHistory({ kidId }: { kidId: string }) {
  const [open, setOpen] = useState(false)
  const query = useShepherdHistory(kidId, open)
  return (
    <details className="mt-4 border-t-2 border-line pt-1" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{copy.title}</summary>
      {open && (
        <Loaded query={query}>
          {(changes) =>
            changes.length === 0 ? (
              <p className="mt-1 text-muted">{copy.noneForKid}</p>
            ) : (
              <ol aria-label={copy.title} className="divide-y-2 divide-line">
                {changes.map((change) => (
                  <li key={change.id} className="py-2.5">
                    <p className="font-extrabold">{titleOf(change)}</p>
                    <Made change={change} />
                  </li>
                ))}
              </ol>
            )
          }
        </Loaded>
      )}
    </details>
  )
}
