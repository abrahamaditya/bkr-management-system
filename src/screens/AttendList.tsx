import { CloudOff, X } from 'lucide-react'
import { memo, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { LongList } from '../components/LongList'
import { Avatar, Chip, ChipRow } from '../components/ui'
import { branch } from '../config/current'
import { useElsewhere, type ListedKid } from '../data/attendance'
import { useStuck } from '../data/outbox'
import { useData, useKids } from '../data/provider'
import type { KidSummary } from '../data/api'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { ABSENT_SORTS, absentFields, PRESENT_SORTS, presentFields } from '../domain/lists'
import { dotted, formatClock } from '../domain/time'
import { ageText, text } from '../text/id'

export interface Person {
  kidId: string
  name: string
}

export function KidMeta({ birthDate, groupName }: { birthDate: string | null; groupName: string | null }) {
  const { today } = useData()
  return (
    <span className="block truncate text-[0.95rem] font-semibold text-muted">
      {ageText(ageOn(birthDate, today))}
      {groupName && `, ${groupName}`}
    </span>
  )
}

export const KidLine = memo(({ item, waiting = false }: { item: ListedKid; waiting?: boolean }) => (
  <div className="flex items-center gap-3">
    <Avatar id={item.kidId} name={item.name} />
    <span className="min-w-0 flex-1">
      <span className="line-clamp-2 text-lg leading-tight font-extrabold">{item.name}</span>
      <KidMeta {...item} />
    </span>
    {waiting && <CloudOff size={20} strokeWidth={2.8} className="shrink-0 text-warn" aria-label={text.unsent.mark} />}
    <span className="font-bold text-muted tabular-nums">{formatClock(new Date(item.attendedAt))}</span>
  </div>
))

const Rows = ({ children }: { children: ReactNode }) => <ul className="card divide-y-2 divide-line overflow-hidden">{children}</ul>
const ROW = '[contain-intrinsic-size:auto_5rem] [content-visibility:auto]'
const Nothing = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center py-10 text-center">
    <KidTrio className="w-44 opacity-80" />
    <p className="mt-3 font-bold text-muted">{children}</p>
  </div>
)

interface Props {
  serviceId: string
  present: ListedKid[]
  /** Setelah absen ditutup, yang belum hadir menjadi tidak hadir. */
  ended: boolean
  onCancel: ((kid: Person) => void) | null
  /** Di laptop kolom pencarian anak sudah ada di sebelahnya. */
  searchable?: boolean
}

/** Layar absen digambar ulang di setiap ketukan, sedangkan daftarnya hanya kalau isinya berubah. */
export const AttendList = memo(function AttendList({ serviceId, present, ended, onCancel, searchable = true }: Props) {
  const { currentScope } = useData()
  const query = useKids(currentScope)
  const [absentShown, setAbsentShown] = useState(false)
  // AB-11: semua anak terdaftar yang belum absen.
  const absent = useMemo(() => {
    const here = new Set(present.map((kid) => kid.kidId))
    return query.data?.filter((kid) => !here.has(kid.id))
  }, [present, query.data])
  const absentLabel = ended ? text.attend.absent : text.attend.notYet
  return (
    <div>
      <ChipRow label={text.attend.listLabel}>
        <Chip active={!absentShown} onClick={() => setAbsentShown(false)}>{`${text.attend.present} ${present.length}`}</Chip>
        <Chip active={absentShown} onClick={() => setAbsentShown(true)}>{`${absentLabel} ${absent?.length ?? ''}`.trim()}</Chip>
      </ChipRow>
      {absentShown ? (
        <Loaded query={{ ...query, data: absent }}>{(kids) => <Absent serviceId={serviceId} kids={kids} ended={ended} searchable={searchable} />}</Loaded>
      ) : (
        <Present items={present} onCancel={onCancel} searchable={searchable} />
      )}
    </div>
  )
})

const matchesKid = (kid: ListedKid, query: string) => matchesSearch({ id: kid.kidId, name: kid.name }, query)

function Present({ items, onCancel, searchable }: { items: ListedKid[] } & Pick<Props, 'onCancel' | 'searchable'>) {
  const { today } = useData()
  const { waiting } = useStuck()
  const fields = useMemo(() => presentFields(today, branch.features), [today])
  const tools = useList(items, { fields, sorts: PRESENT_SORTS, match: matchesKid, local: true })
  if (items.length === 0) return <Nothing>{text.attend.noneYet}</Nothing>
  return (
    <>
      <ListBar tools={tools} count={text.kids.count} search={searchable ? text.kids.searchLabel : undefined} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Rows>
          <LongList items={tools.shown}>{(item) => (
            <li key={item.kidId} className={`flex items-center gap-1 pr-2 ${ROW}`}>
              <Link to={`/anak/${item.kidId}`} className="min-w-0 flex-1 px-4 py-3">
                <KidLine item={item} waiting={item.unsent && waiting.length > 0} />
              </Link>
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(item)}
                  aria-label={text.attend.cancelFor(item.name)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <X size={22} strokeWidth={3} aria-hidden="true" />
                </button>
              )}
            </li>
          )}</LongList>
        </Rows>
      )}
    </>
  )
}

/** AB-11 dan AB-12 */
function Absent({ serviceId, kids, ended, searchable }: { kids: KidSummary[] } & Pick<Props, 'serviceId' | 'ended' | 'searchable'>) {
  const { today } = useData()
  const others = useElsewhere(serviceId).data
  const visits = useMemo(() => {
    const byKid = new Map<string, string[]>()
    for (const visit of others ?? []) byKid.set(visit.kidId, [...(byKid.get(visit.kidId) ?? []), `${visit.name} ${dotted(visit.time)}`])
    return byKid
  }, [others])
  const elsewhere = kids.filter((kid) => visits.has(kid.id)).length
  const fields = useMemo(() => absentFields(today, branch.features.groups, elsewhere > 0 ? visits : null), [today, visits, elsewhere])
  const tools = useList(kids, { fields, sorts: ABSENT_SORTS, match: matchesSearch, local: true })
  if (kids.length === 0) return <Nothing>{text.attend.everyone}</Nothing>
  return (
    <>
      {elsewhere > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-3">
          {[[kids.length - elsewhere, text.attend.nowhere(ended)], [elsewhere, text.attend.elsewhere]].map(([count, name]) => (
            <div key={name} className="flex flex-col-reverse rounded-2xl bg-primary-soft px-4 py-3">
              <dt className="text-[0.95rem] leading-snug font-bold text-muted">{name}</dt>
              <dd className="font-display text-2xl leading-tight font-bold text-primary">{count}</dd>
            </div>
          ))}
        </dl>
      )}
      <ListBar tools={tools} count={text.kids.count} search={searchable ? text.kids.searchLabel : undefined} />
      <ListCount tools={tools} count={text.kids.count} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Rows>
          <LongList items={tools.shown}>{(kid) => (
            <li key={kid.id} className={ROW}>
              <Link to={`/anak/${kid.id}`} className="flex items-center gap-3 px-4 py-3">
                <Avatar id={kid.id} name={kid.name} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-lg leading-tight font-extrabold">{kid.name}</span>
                  <KidMeta {...kid} />
                  {visits.has(kid.id) && (
                    <span className="block text-[0.95rem] leading-snug font-bold text-success">
                      {text.attend.wentTo(visits.get(kid.id)!.join(', '))}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          )}</LongList>
        </Rows>
      )}
    </>
  )
}
