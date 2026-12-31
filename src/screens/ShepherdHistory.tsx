import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { SubHeader } from '../components/form'
import { Frame } from '../components/Frame'
import { LongList } from '../components/LongList'
import { Rows } from '../components/rows'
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
  return <p className="text-[0.95rem] leading-snug text-muted">{text.points.by(staffName(by, actorRole), formatMediumDate(jakartaDate(time)), formatClock(time))}</p>
}

/** GB-8, hanya untuk superadmin. */
export function ShepherdHistory() {
  return (
    <Frame head={<SubHeader title={copy.title} fallback="/penggembalaan?lihat=semua" />}>
      <Loaded query={useShepherdHistory(null)}>{(changes) => (changes.length === 0 ? <None /> : <Changes changes={changes} />)}</Loaded>
    </Frame>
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
      <ListBar tools={tools} count={copy.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={copy.count} />
      {moves.length === 0 ? (
        <NoMatch tools={tools}>{copy.noMatch}</NoMatch>
      ) : (
        <Rows label={copy.title}><Searched query={tools.search}><LongList items={moves} step={15}>{(move) => <Move key={move.id} move={move} />}</LongList></Searched></Rows>
      )}
    </>
  )
}

const FIRST = 6
function Move({ move }: { move: ShepherdMove }) {
  const [all, setAll] = useState(false)
  const kids = all ? move.kids : move.kids.slice(0, FIRST)
  return (
    <li className="py-3">
      <p className="row-title">{titleOf(move)}{move.kids.length > 1 && `, ${copy.kids(move.kids.length)}`}</p>
      <Made change={move} />
      <ul className="-mb-1.5 flex flex-wrap gap-x-5">
        {kids.map(({ id, name }) => (
          <li key={id ?? name}>
            {id ? (
              <Link to={`/anak/${id}`} className="inline-block min-h-11 content-center font-bold text-primary"><Highlight>{name}</Highlight></Link>
            ) : (
              <span className="inline-block min-h-11 content-center font-bold text-muted"><Highlight>{name}</Highlight></span>
            )}
          </li>
        ))}
      </ul>
      {kids.length < move.kids.length && (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 font-bold text-primary underline-offset-4 hover:underline">{copy.all(move.kids.length)}</button>
      )}
    </li>
  )
}

/** Di profil anak. Diambil setelah dibuka saja. */
export function KidShepherdHistory({ kidId }: { kidId: string }) {
  const [open, setOpen] = useState(false)
  const query = useShepherdHistory(kidId, open)
  return (
    <details className="mt-5 border-t border-line pt-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{copy.title}</summary>
      {open && (
        <Loaded query={query}>
          {(changes) =>
            changes.length === 0 ? (
              <p className="mt-1 text-muted">{copy.noneForKid}</p>
            ) : (
              <ol aria-label={copy.title} className="divide-y divide-line">
                {changes.map((change) => (
                  <li key={change.id} className="py-2.5">
                    <p className="font-bold">{titleOf(change)}</p>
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
