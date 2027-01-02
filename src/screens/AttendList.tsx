import { CloudOff, QrCode, Search, X } from 'lucide-react'
import { memo, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ListBar, ListCount, NoMatch, SortPick, useList, type ListTools } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { LongList } from '../components/LongList'
import { Avatar, Chip, ChipRow } from '../components/ui'
import { branch } from '../config/current'
import { useElsewhere, type ListedKid } from '../data/attendance'
import { useStuck } from '../data/outbox'
import { recordedLate, type ServiceTime } from '../domain/attendance'
import { useData, useKidIndex, useKids } from '../data/provider'
import type { KidSummary, Method, Service } from '../data/api'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { ABSENT_SORTS, absentFields, PRESENT_SORTS, presentFields } from '../domain/lists'
import { dotted, formatClock, formatShortDate, jakartaDate } from '../domain/time'
import { ageText, text } from '../text/id'
import { NoticeMarks } from './KidNotices'

export interface Person {
  kidId: string
  name: string
}

/** Di bawah nama, sama seperti di Daftar Anak. */
const KidId = ({ children, inline = false }: { children: string; inline?: boolean }) => (
  <span className={`mt-0.5 text-[0.95rem] leading-snug text-muted tabular-nums ${inline ? 'inline-block' : 'block'}`}>
    <Highlight>{children}</Highlight>
  </span>
)

export function KidMeta({ id, birthDate, groupName }: { id: string; birthDate: string | null; groupName: string | null }) {
  const { today } = useData()
  return (
    <>
      <KidId inline>{id}</KidId>
      <span className="inline-block max-w-full truncate align-bottom text-[0.95rem] leading-snug text-muted">
        <span aria-hidden="true" className="mx-1.5">·</span>
        {ageText(ageOn(birthDate, today))}
        {groupName && `, ${groupName}`}
      </span>
    </>
  )
}

/** AB-8: jam absennya, dan di MDL juga caranya. Di Arcadia semuanya manual (AB-6), jadi cukup jamnya. */
export function CheckedIn({ at, method, start = false }: { at: string; method: Method; /** Di depan namanya. */ start?: boolean }) {
  const Icon = method === 'Scan QR' ? QrCode : Search
  return (
    <span className={`flex shrink-0 flex-col leading-tight ${start ? 'items-start' : 'items-end'}`}>
      <span className="font-display text-lg leading-tight font-bold tabular-nums">{formatClock(new Date(at))}</span>
      {branch.features.scan && (
        <span className="flex items-center gap-1 text-sm font-semibold text-muted">
          <Icon size={14} strokeWidth={2.8} aria-hidden="true" />
          {text.profile.methods[method]}
        </span>
      )}
    </span>
  )
}

/** Yang baru saja absen, di bawah kamera. */
export const KidLine = ({ item, service }: { item: ListedKid; service: ServiceTime }) => (
  <div className="flex items-center gap-3">
    <Avatar id={item.kidId} name={item.name} />
    <About item={item} service={service} />
    {!recordedLate(service, new Date(item.attendedAt)) && <CheckedIn at={item.attendedAt} method={item.method} />}
  </div>
)

/**
 * Satu anak di daftar hadir. Jamnya di depan, jadi terbaca sebagai catatan dan tidak tertukar dengan daftar untuk memilih nama.
 * kid: datanya, untuk mengingatkan yang perlu dibereskan.
 */
const Entry = memo(({ item, service, kid, waiting = false }: { item: ListedKid; service: ServiceTime; kid?: KidSummary; waiting?: boolean }) => (
  <div className="flex items-center gap-3">
    <span className={`flex shrink-0 items-center self-stretch border-r-2 border-line pr-2 ${branch.features.scan ? 'w-20' : 'w-16'}`}>
      {recordedLate(service, new Date(item.attendedAt)) ? <span className="text-sm font-bold text-muted">{text.attend.late.mark}</span> : <CheckedIn start at={item.attendedAt} method={item.method} />}
    </span>
    <About item={item} service={service} note={<NoticeMarks kid={kid} end />} />
    {waiting && <CloudOff size={20} strokeWidth={2.8} className="shrink-0 text-warn" aria-label={text.unsent.mark} />}
  </div>
))

/** service: ibadahnya. Absen susulan (AB-15) tidak punya jam datang, jadi yang ditulis kapan dicatatnya. */
function About({ item, service, note }: { item: ListedKid; service: ServiceTime; note?: ReactNode }) {
  const at = new Date(item.attendedAt)
  return (
    <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-x-4">
      <span className="block min-w-0 flex-1">
        <span className="block row-title"><Highlight>{item.name}</Highlight></span>
        {item.former ? (
          <>
            <KidId>{item.kidId}</KidId>
            <span className="block text-[0.95rem] leading-snug text-muted">{text.attend.former}</span>
          </>
        ) : (
          <KidMeta {...item} id={item.kidId} />
        )}
        {recordedLate(service, at) && <span className="block text-[0.95rem] text-muted">{text.profile.recorded(formatShortDate(jakartaDate(at)), formatClock(at))}</span>}
      </span>
      {note && <span className="mt-1 block shrink-0 sm:mt-0 sm:text-right">{note}</span>}
    </span>
  )
}

/** Satu kotak untuk setiap anak, jadi jam dan tombolnya jelas milik siapa. Di panel samping daftarnya bergulir sendiri. */
const Boxes = ({ side, children }: { side: boolean; children: ReactNode }) => (
  <ul className={`grid gap-2.5 ${side ? 'min-h-0 auto-rows-max overflow-y-auto overscroll-contain rounded-3xl [scrollbar-width:thin]' : ''}`}>{children}</ul>
)
const box = (side: boolean) => `[contain-intrinsic-size:auto_4.5rem] [content-visibility:auto] ${side ? 'rounded-3xl bg-surface' : 'rounded-[1.75rem] bg-tile'}`

/** Di panel samping jumlahnya sudah ada di pilihannya, jadi cukup urutan dan filternya. */
function Tools<T>({ tools, side }: { tools: ListTools<T>; side: boolean }) {
  const { shown, total } = tools
  if (!side)
    return (
      <>
        <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} />
        <ListCount tools={tools} count={text.kids.count} />
      </>
    )
  return (
    <div className="mb-3">
      <ListBar small tools={tools} count={text.kids.count} lead={<div className="flex h-full items-center font-bold text-muted"><SortPick tools={tools} /></div>} />
      <p role="status" className={shown.length === total ? 'sr-only' : 'mt-3 font-bold text-muted'}>{shown.length === total ? text.kids.count(total) : text.filter.some(shown.length, text.kids.count(total))}</p>
    </div>
  )
}
const Nothing = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center py-10 text-center">
    <KidTrio className="w-44 opacity-80" />
    <p className="mt-3 font-bold text-muted">{children}</p>
  </div>
)

interface Props {
  service: Service
  present: ListedKid[]
  /** Setelah absen ditutup, yang belum hadir menjadi tidak hadir. */
  ended: boolean
  onCancel: ((kid: Person) => void) | null
  /** Panel di samping Scan dan Cari Nama di laptop. Kolom pencarian anak sudah ada di sebelahnya. */
  side?: boolean
}

/** Layar absen digambar ulang di setiap ketukan, sedangkan daftarnya hanya kalau isinya berubah. */
export const AttendList = memo(function AttendList({ service, present, ended, onCancel, side = false }: Props) {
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
    <div className={side ? `sticky top-5 flex max-h-[calc(100dvh-2.5rem)] flex-col rounded-[2rem] p-4 ${absentShown ? 'bg-tile' : 'bg-success-soft'}` : ''}>
      {side && <h2 className="mb-3 text-xl leading-tight">{text.attend.listTitle}</h2>}
      <div className={side ? 'mb-3' : 'mb-5'}>
        <ChipRow label={text.attend.listLabel}>
          <Chip active={!absentShown} onClick={() => setAbsentShown(false)}>{`${text.attend.present} ${present.length}`}</Chip>
          <Chip active={absentShown} onClick={() => setAbsentShown(true)}>{`${absentLabel} ${absent?.length ?? ''}`.trim()}</Chip>
        </ChipRow>
      </div>
      {absentShown ? (
        <Loaded query={{ ...query, data: absent }}>{(kids) => <Absent serviceId={service.id} kids={kids} ended={ended} side={side} />}</Loaded>
      ) : (
        <Present items={present} service={service} onCancel={onCancel} side={side} />
      )}
    </div>
  )
})

const matchesKid = (kid: ListedKid, query: string) => matchesSearch({ id: kid.kidId, name: kid.name }, query)

function Present({ items, service, onCancel, side }: { items: ListedKid[]; side: boolean } & Pick<Props, 'service' | 'onCancel'>) {
  const { today } = useData()
  const { waiting } = useStuck()
  const kids = useKidIndex()
  const fields = useMemo(() => presentFields(today, branch.features, kids), [today, kids])
  const tools = useList(items, { fields, sorts: PRESENT_SORTS, match: matchesKid, local: true })
  if (items.length === 0) return <Nothing>{text.attend.noneYet}</Nothing>
  return (
    <>
      <Tools tools={tools} side={side} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Searched query={tools.search}><Boxes side={side}>
          <LongList items={tools.shown}>{(item) => item.former ? (
            <li key={item.kidId} className={`py-3 pr-5 pl-4 ${box(side)}`}><Entry item={item} service={service} /></li>
          ) : (
            <li key={item.kidId} className={`flex items-center ${box(side)}`}>
              <Link to={`/anak/${item.kidId}`} className={`min-w-0 flex-1 rounded-[inherit] py-3 pl-4 ${onCancel ? 'pr-1' : 'pr-5'}`}>
                <Entry item={item} service={service} kid={kids.get(item.kidId)} waiting={item.unsent && waiting.length > 0} />
              </Link>
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(item)}
                  aria-label={text.attend.cancelFor(item.name)}
                  title={text.attend.cancelYes}
                  className="mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <X size={20} strokeWidth={3} aria-hidden="true" />
                </button>
              )}
            </li>
          )}</LongList>
        </Boxes></Searched>
      )}
    </>
  )
}

/** AB-11 dan AB-12 */
function Absent({ serviceId, kids, ended, side }: { serviceId: string; kids: KidSummary[]; ended: boolean; side: boolean }) {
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
        <dl className="mb-5 flex flex-wrap gap-x-5 gap-y-1.5 leading-snug">
          {[[kids.length - elsewhere, text.attend.nowhere(ended)], [elsewhere, text.attend.elsewhere]].map(([count, name]) => (
            <div key={name} className="flex flex-row-reverse items-baseline gap-1.5">
              <dt className="text-muted">{name}</dt>
              <dd className="font-bold">{count}</dd>
            </div>
          ))}
        </dl>
      )}
      <Tools tools={tools} side={side} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Searched query={tools.search}><Boxes side={side}>
          <LongList items={tools.shown}>{(kid) => (
            <li key={kid.id} className={box(side)}>
              <Link to={`/anak/${kid.id}`} className={`flex items-center gap-3 rounded-[inherit] py-3 ${side ? 'px-4' : 'px-3.5'}`}>
                {!side && <Avatar id={kid.id} name={kid.name} />}
                <span className="min-w-0 flex-1">
                  <span className="block row-title"><Highlight>{kid.name}</Highlight></span>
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
        </Boxes></Searched>
      )}
    </>
  )
}
