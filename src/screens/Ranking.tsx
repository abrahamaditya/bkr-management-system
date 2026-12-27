import { Crown } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded, ScopePicker } from '../components/data'
import { FilterBar, NoMatch, useList } from '../components/filter'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { Avatar, KeepPeriod } from '../components/ui'
import type { KidSummary } from '../data/api'
import { useData, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { rankFields } from '../domain/lists'
import { rankKids } from '../domain/points'
import { ageText, text } from '../text/id'

type Ranked = ReturnType<typeof rankKids<KidSummary>>[number]

export function Ranking() {
  const { scope } = useData()
  return (
    <Page title={text.ranking.title} actions={<ScopePicker />}>
      <Loaded query={useKids(scope)}>{(all) => <Board kids={all} scope={scope} />}</Loaded>
    </Page>
  )
}

function Board({ kids: all, scope }: { kids: KidSummary[]; scope: string }) {
  const { today } = useData()
  const fields = useMemo(() => rankFields(today), [today])
  const tools = useList(all, { fields })
  const { shown: kids, query } = tools
  const ranked = useMemo(() => rankKids(kids), [kids])
  const unranked = kids.length - ranked.length
  const bar = (
    <>
      <FilterBar tools={tools} search={text.kids.searchLabel} quick="grup" done={ranked.length === 0 ? null : text.filter.show(text.kids.count(ranked.length))} />
      {/* PO-11: yang diperingkat hanya yang cocok dengan filter, sedangkan pencarian tidak mengubah peringkat. */}
      {tools.active > 0 && ranked.length > 0 && <p role="status" className="mt-3 text-center font-bold text-muted">{text.ranking.among(ranked.length)}</p>}
    </>
  )
  if (ranked.length === 0 && tools.active > 0) return <>{bar}<NoMatch tools={tools}>{text.ranking.noMatch}</NoMatch></>
  if (ranked.length > 0 && query.trim()) {
    const found = ranked.filter((item) => matchesSearch(item.kid, query))
    return (
      <>
        {bar}
        {found.length === 0 ? (
          <NoMatch tools={tools}>{text.ranking.noMatch}</NoMatch>
        ) : (
          <ol className="card mt-4 divide-y-2 divide-line overflow-hidden"><LongList items={found}>{(item) => <Row key={item.kid.id} {...item} best={ranked[0]!.kid.points} />}</LongList></ol>
        )}
      </>
    )
  }
  if (ranked.length === 0)
    return (
      <div className="flex flex-col items-center py-14 text-center">
        <KidTrio className="w-52" />
        <h2 className="mt-4 text-2xl"><KeepPeriod>{text.ranking.empty(scope)}</KeepPeriod></h2>
      </div>
    )
  const rest = ranked.slice(3)
  return (
    <>
    {bar}
    <div className="mt-6 lg:grid lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <section aria-label={text.ranking.podium}>
        <ol className="mx-auto flex max-w-md items-end justify-center gap-2">
          {ranked.slice(0, 3).map((item, i) => (
            <Podium key={item.kid.id} {...item} place={i} />
          ))}
        </ol>
      </section>
      <section aria-label={text.ranking.rest} className="mt-5 lg:mt-0">
        {rest.length > 0 && (
          <ol className="card divide-y-2 divide-line overflow-hidden">
            <LongList items={rest}>{(item) => <Row key={item.kid.id} {...item} best={ranked[0]!.kid.points} />}</LongList>
          </ol>
        )}
        {unranked > 0 && <p className="mt-3 text-center font-bold text-muted">{text.ranking.unranked(unranked)}</p>}
      </section>
    </div>
    </>
  )
}

/** Tinggi podium mengikuti peringkat, jadi dua anak dengan poin yang sama berdiri sama tinggi. */
const BLOCK: Record<number, { height: string; face: string; edge: string }> = {
  1: { height: 'h-32', face: 'var(--sun)', edge: 'var(--sun-edge)' },
  2: { height: 'h-24', face: 'var(--silver)', edge: 'var(--silver-edge)' },
  3: { height: 'h-18', face: 'var(--bronze)', edge: 'var(--bronze-edge)' },
}
/** Juara pertama di tengah. Urutan bacanya tetap satu, dua, tiga. */
const COLUMN = ['order-2', 'order-1', 'order-3']

function Podium({ rank, kid, place }: Ranked & { place: number }) {
  const block = BLOCK[rank]!
  return (
    <li className={`min-w-0 flex-1 ${COLUMN[place]}`}>
      <Link to={`/anak/${kid.id}`} className="flex flex-col items-center text-center">
        {rank === 1 && <Crown size={34} strokeWidth={2.4} fill="var(--sun)" className="-mb-1 animate-pop text-[var(--sun-edge)]" aria-hidden="true" />}
        <span className="rounded-full border-4 border-surface shadow"><Avatar id={kid.id} name={kid.name} size={rank === 1 ? 88 : 68} /></span>
        <span className="mt-1 line-clamp-2 min-h-10 leading-5 font-extrabold wrap-break-word">{kid.name}</span>
        <span className="mb-2 font-bold text-muted tabular-nums">{text.ranking.points(kid.points)}</span>
        <span
          className={`flex w-full items-start justify-center rounded-t-2xl pt-2 text-shade font-display text-4xl leading-none font-extrabold ${block.height}`}
          style={{ background: block.face, boxShadow: `inset 0 -6px 0 ${block.edge}` }}
        >
          <span className="sr-only">{text.ranking.place(rank)}</span>
          <span aria-hidden="true">{rank}</span>
        </span>
      </Link>
    </li>
  )
}

function Row({ rank, kid, best }: Ranked & { best: number }) {
  const { today } = useData()
  return (
    <li>
      <Link to={`/anak/${kid.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
        <span className="w-8 shrink-0 text-center font-display text-xl font-bold text-muted tabular-nums">
          <span className="sr-only">{text.ranking.place(rank)}</span>
          <span aria-hidden="true">{rank}</span>
        </span>
        <Avatar id={kid.id} name={kid.name} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold">{kid.name}</span>
          <span className="block truncate text-muted">
            {[ageText(ageOn(kid.birthDate, today)), kid.groupName].filter(Boolean).join(', ')}
          </span>
          <span className="mt-1 block h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <span className="block h-full rounded-full bg-sun" style={{ width: `${(kid.points / best) * 100}%` }} />
          </span>
        </span>
        <span className="shrink-0 text-right font-display text-xl font-bold tabular-nums">
          {kid.points}
          <span className="block font-sans text-sm font-bold text-muted">{text.kids.points}</span>
        </span>
      </Link>
    </li>
  )
}
