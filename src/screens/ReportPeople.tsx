// Daftar nama di balik angka Rekap: anak menurut kali hadirnya, anak yang perlu perhatian, dan kakak menurut kali melayaninya.
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { ListBar, ListCount, NoMatch, NumberInput, useList, type ListTools } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { lastDate } from '../components/KidContact'
import { LongList } from '../components/LongList'
import { Place, RowArrow } from '../components/rows'
import { Avatar, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { FollowUpKid, FollowUpList, ServedHelper } from '../data/api'
import { useShepherds } from '../data/flock'
import { useData } from '../data/provider'
import { ageOn } from '../domain/age'
import { byText, type FilterField, type SortOption } from '../domain/filter'
import { matchesSearch } from '../domain/kid'
import { ageField, ageSorts, batchField, exactAgeField, kidFields, lastField, lastSort, mobileField, nameSort, percentField, percentSorts, shepherdField, valuesField } from '../domain/lists'
import { placesOf } from '../domain/rank'
import { attendancePercent } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import type { KidTimes } from '../report/attendance'
import type { FollowUpId } from '../report/content'
import { ageText, text } from '../text/id'

const copy = text.report
const { groups, points, cards } = branch.features

const often = <T extends { times: number; name: string }>(most: string, least: string): SortOption<T>[] => {
  const name = byText<T>((item) => item.name)
  return [
    { id: 'sering', label: most, compare: (a, b) => b.times - a.times || name(a, b) },
    { id: 'jarang', label: least, compare: (a, b) => a.times - b.times || name(a, b) },
    { id: 'nama', label: text.filter.sorts.name, compare: name },
  ]
}
const KID_SORTS = often<KidTimes>(text.filter.sorts.most, text.filter.sorts.least)
const HELPER_SORTS = often<ServedHelper>(copy.helperSheet.most, copy.helperSheet.least)

/** Peringkat di ibadah dan tanggal yang sedang dilihat. Tidak berubah oleh filter, dan yang belum pernah datang tidak diberi. */
const usePlaces = (all: { id: string; times: number }[]) =>
  useMemo(() => {
    const places = placesOf(all.map((item) => item.times))
    return new Map(all.flatMap((item, i) => (item.times > 0 ? [[item.id, places[i]!] as const] : [])))
  }, [all])

const ROW = '-mx-2 flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2.5'
const Row = ({ to, children }: { to: string | null; children: ReactNode }) =>
  to === null ? <div className={`${ROW} pr-10`}>{children}</div> : <Link to={to} className={`${ROW} hover:bg-tile`}>{children}<RowArrow /></Link>

/** Isi lembar yang bergulir sendiri, di bawah judul yang diam. Di laptop tingginya tetap, supaya kotaknya tidak mengecil waktu mencari nama. */
function People<T extends { id: string; name: string }>({ places, tools, count, none, search, to, detail, value, children }: {
  /** Peringkat setiap orang, kalau daftarnya memakai peringkat. */
  places?: Map<string, number>
  tools: ListTools<T>
  count: (n: number) => string
  none: string
  search: string
  /** null: tidak ada halamannya, misalnya data anak yang sudah dihapus. */
  to: (item: T) => string | null
  detail: (item: T) => string
  value: (item: T) => string | null
  children?: ReactNode
}) {
  const ranked = places !== undefined && tools.shown.some((item) => places.has(item.id))
  return (
    <div className="-mx-6 mt-3 min-h-0 flex-1 overflow-y-auto sm:basis-[38rem] overscroll-contain px-6 pb-4">
      {children}
      <ListBar tools={tools} count={count} search={search} />
      <ListCount tools={tools} count={count} />
      {tools.shown.length === 0 ? (
        <NoMatch tools={tools}>{none}</NoMatch>
      ) : (
        <Searched query={tools.search}><ul className="divide-y divide-line">
          <LongList items={tools.shown}>{(item) => (
            <li key={item.id}>
              <Row to={to(item)}>
                {ranked && <Place rank={places.get(item.id)} />}
                <Avatar id={item.id} name={item.name} size={42} className={ranked ? 'max-sm:hidden' : ''} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 leading-tight font-bold"><Highlight>{item.name}</Highlight></span>
                  <span className="block text-[0.95rem] leading-snug text-muted empty:hidden">{detail(item)}</span>
                </span>
                <span className="shrink-0 font-display font-bold tabular-nums empty:hidden">{value(item)}</span>
              </Row>
            </li>
          )}</LongList>
        </ul></Searched>
      )}
    </div>
  )
}

/** Rentangnya bebas dan boleh tumpang tindih, misalnya 1 sampai 10 lalu 5 sampai 10. */
interface TimesRange {
  range: [string, string]
  onRange: (from: string, to: string) => void
  onClose: () => void
}
const within = <T extends { times: number }>(items: T[], from: string, to: string) => items.filter((item) => (!from || item.times >= Number(from)) && (!to || item.times <= Number(to)))

const RangeInputs = ({ range: [from, to], onRange }: Omit<TimesRange, 'onClose'>) => (
  <div className="mb-4 grid grid-cols-2 gap-3">
    <NumberInput label={copy.timesSheet.from} example={text.examples.from} unit={copy.timesSheet.unit} value={from} onChange={(next) => onRange(next, to)} />
    <NumberInput label={copy.timesSheet.to} example={text.examples.to} unit={copy.timesSheet.unit} value={to} onChange={(next) => onRange(from, next)} />
  </div>
)

/** about: ibadah dan rentang tanggal yang dihitung. */
export function KidTimesSheet({ kids, about, range: [from, to], onRange, onClose }: { kids: KidTimes[]; about: string } & TimesRange) {
  const { today } = useData()
  const places = usePlaces(kids)
  const inside = useMemo(() => within(kids, from, to), [kids, from, to])
  // Kali hadir sudah diatur lewat rentangnya, di ibadah yang sedang dilihat.
  const fields = useMemo(() => kidFields(today, { groups, points, cards }, null).filter((field) => field.key !== 'hadir') as unknown as FilterField<KidTimes>[], [today])
  const tools = useList(inside, { fields, sorts: KID_SORTS, match: matchesSearch, local: true })
  return (
    <Sheet title={copy.timesSheet.title} long onClose={onClose}>
      <p className="text-muted">{about}</p>
      <People
        places={places}
        tools={tools}
        count={text.kids.count}
        none={copy.timesSheet.none}
        search={copy.timesSheet.search}
        to={(kid) => (kid.former ? null : `/anak/${kid.id}`)}
        detail={(kid) => kid.former ? text.attend.former : [ageText(ageOn(kid.birthDate, today)), kid.groupName].filter(Boolean).join(', ')}
        value={(kid) => text.profile.times(kid.times)}
      >
        <RangeInputs range={[from, to]} onRange={onRange} />
      </People>
    </Sheet>
  )
}

const FOLLOW_UP_SORTS = [nameSort<FollowUpKid>(), ...percentSorts<FollowUpKid>().reverse(), lastSort<FollowUpKid>(), ...ageSorts<FollowUpKid>()]
const NEVER_SORTS = FOLLOW_UP_SORTS.filter((sort) => !sort.id.startsWith('persen'))

/** FU-1 sampai FU-3, hanya di MDL. Hanya untuk dibaca. Nomor HP orang tuanya ada di profil anak. */
export function FollowUpSheet({ id, data, scope, onClose }: { id: FollowUpId; data: FollowUpList; scope: string; onClose: () => void }) {
  const { today } = useData()
  const { role } = useSession()
  const pairs = useShepherds(role === 'superadmin').data
  const kids = data[id]
  const fields = useMemo(
    () => [
      // Kartu dibagikan per batch, jadi daftarnya bisa dipersempit ke satu batch.
      ...(id === 'cards' ? [batchField(kids)] : []),
      ageField<FollowUpKid>(today),
      exactAgeField<FollowUpKid>(today),
      ...(id === 'never' ? [] : [percentField<FollowUpKid>()]),
      lastField<FollowUpKid>(),
      mobileField<FollowUpKid>(),
      ...(pairs ? [shepherdField<FollowUpKid>(pairs)] : []),
    ],
    [id, kids, today, pairs],
  )
  const tools = useList(kids, { fields, sorts: id === 'never' ? NEVER_SORTS : FOLLOW_UP_SORTS, match: matchesSearch, local: true })
  const follow = text.followUp
  return (
    <Sheet title={follow.titles[id]} long onClose={onClose}>
      {id !== 'cards' && data.through && <p className="text-muted">{follow.through[id](copy.file.scope(scope), formatMediumDate(data.through))}</p>}
      <People
        tools={tools}
        count={text.kids.count}
        none={copy.timesSheet.none}
        search={copy.timesSheet.search}
        to={(kid) => `/anak/${kid.id}`}
        detail={(kid) => [
          ageText(ageOn(kid.birthDate, today)),
          id === 'rare' && follow.days(kid.present, kid.possible),
          kid.last ? follow.seen(lastDate(kid.last, today)) : id === 'cards' && follow.unseen,
        ].filter(Boolean).join(', ')}
        value={(kid) => (id === 'rare' ? percentText(attendancePercent(kid.present, kid.possible) ?? 0) : id === 'cards' && kid.batch !== null ? text.cards.batch(kid.batch) : null)}
      />
    </Sheet>
  )
}
const percentText = (percent: number) => `${percent.toLocaleString('id-ID')}%`

const matchesName = (helper: ServedHelper, query: string) => helper.name.toLowerCase().includes(query.trim().toLowerCase())

export function HelperTimesSheet({ helpers, about, range: [from, to], onRange, onClose }: { helpers: ServedHelper[]; about: string } & TimesRange) {
  const places = usePlaces(helpers)
  const inside = useMemo(() => within(helpers, from, to), [helpers, from, to])
  const fields = useMemo(() => [valuesField<ServedHelper>('tugas', copy.helperSheet.task, helpers, (helper) => helper.tasks, copy.helperSheet.anyTask)], [helpers])
  const tools = useList(inside, { fields, sorts: HELPER_SORTS, match: matchesName, local: true })
  return (
    <Sheet title={copy.helperSheet.title} long onClose={onClose}>
      <p className="text-muted">{about}</p>
      <People places={places} value={(helper) => text.profile.times(helper.times)} tools={tools} count={copy.helperSheet.count} none={copy.helperSheet.none} search={copy.helperSheet.search} to={(helper) => `/pembina/${helper.id}`} detail={(helper) => helper.tasks.join(', ')}>
        <RangeInputs range={[from, to]} onRange={onRange} />
      </People>
    </Sheet>
  )
}
