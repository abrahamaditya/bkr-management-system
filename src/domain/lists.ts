// Filter dan urutan yang dipakai lebih dari satu daftar.
import type { Account, CardBatch, CardPayment, CardReason, FlockHelper, FlockKid, FollowUpKid, HelperFaith, HelperRecord, KidSummary, MissingColumn, PaidReason, ReportStatus, Service, ServiceReportRow, Shepherd, ShepherdChange, WaitingCard } from '../data/api'
import { branch } from '../config/current'
import type { ListedKid } from '../data/attendance'
import { completenessText, monthTitle, staffName, text } from '../text/id'
import { AGE_RANGES, ageOn, ageRangeOf } from './age'
import { serviceStatus, type ServiceStatus } from './attendance'
import { byText, byValue, type FilterField, type SortOption } from './filter'
import { byName, CARD_FILTERS, cardStatus, GROUPS, NO_GROUP } from './kid'
import { GEMAR_POINTS, type Gemar } from './points'
import { attendancePercent, whatsappNumber } from './report'
import type { RosterCell } from './roster'
import { dotted, formatLongDate, formatShortDate, jakartaDate } from './time'
import { byTeam, COOLS, KOMS, NOT_YET, STANDINGS, type Membership } from './helper'

const copy = text.filter.fields
type Born = { birthDate: string | null }
type Days = { present: number; possible: number }

export const NONE = 'kosong'
const oneOf = <T>(key: string, label: string, options: readonly (readonly [string, string, (item: T) => boolean])[], menu?: string): FilterField<T> => ({
  key, label, kind: 'choice', menu, choices: options.map(([id, name, test]) => ({ id, label: name, test })),
})
export const choiceField = oneOf

export const ageField = <T extends Born>(today: string): FilterField<T> =>
  oneOf<T>('umur', copy.age, [
    ...AGE_RANGES.map(({ id }) => [id, text.age.range(id), (kid: T) => ageRangeOf(kid.birthDate, today) === id] as const),
    [NONE, text.age.unknown, (kid) => ageRangeOf(kid.birthDate, today) === null],
  ])
export const exactAgeField = <T extends Born>(today: string): FilterField<T> => ({
  key: 'umur-tepat', label: copy.exactAge, kind: 'number', unit: 'tahun', of: (kid) => ageOn(kid.birthDate, today)?.years ?? null,
})
export const birthMonthField = <T extends Born>(label: string = copy.birthMonth): FilterField<T> =>
  oneOf<T>('bulan', label, text.months.map((name, i) => [String(i + 1), name, (item: T) => Number(item.birthDate?.slice(5, 7)) === i + 1] as const), copy.anyMonth)
export const groupField = <T extends { groupName: string | null }>(): FilterField<T> =>
  oneOf<T>('grup', copy.group, [...GROUPS.map((name) => [name, name, (kid: T) => kid.groupName === name] as const), [NO_GROUP, text.kids.noGroup, (kid) => !kid.groupName]])
export const percentField = <T extends Days>(label: string = copy.percent): FilterField<T> => ({
  key: 'persen', label, kind: 'number', unit: '%', of: (kid) => attendancePercent(kid.present, kid.possible),
})
export const lastField = <T extends { last: string | null }>(): FilterField<T> => ({ key: 'terakhir', label: copy.last, kind: 'date', of: (kid) => kid.last })
export const mobileField = <T extends { mobile: string | null }>(label: string = copy.mobile): FilterField<T> =>
  oneOf<T>('hp', label, [
    ['ada', copy.mobileOk, (item) => whatsappNumber(item.mobile) !== null],
    ['salah', copy.mobileWrong, (item) => Boolean(item.mobile) && whatsappNumber(item.mobile) === null],
    [NONE, copy.mobileEmpty, (item) => !item.mobile],
  ])
/** Hanya superadmin yang tahu siapa menggembalakan siapa (GB-3). */
export function shepherdField<T extends { id: string }>(pairs: Shepherd[]): FilterField<T> {
  const of = new Map(pairs.map((pair) => [pair.kidId, pair.helperId]))
  const helpers = [...new Map(pairs.map((pair) => [pair.helperId, pair.helperName]))].sort(([, a], [, b]) => a.localeCompare(b, 'id'))
  return oneOf<T>('gembala', text.flock.shepherd, [
    [NONE, text.flock.noShepherd, (kid) => !of.has(kid.id)],
    ...helpers.map(([id, name]) => [id, name, (kid: T) => of.get(kid.id) === id] as const),
  ], copy.anyShepherd)
}
/** Pilihan dari isi datanya sendiri, jadi tidak ada pilihan yang selalu kosong. always: yang tetap ditawarkan walaupun kosong. */
const natural = (a: string, b: string) => a.localeCompare(b, 'id', { numeric: true })
export const valuesField = <T>(key: string, label: string, items: T[], of: (item: T) => string[], menu?: string, none?: string, order = natural, always: string[] = []): FilterField<T> => {
  const values = [...new Set([...items.flatMap(of), ...always])].sort(order)
  return oneOf<T>(key, label, [
    ...values.map((value) => [value, value, (item: T) => of(item).includes(value)] as const),
    ...(none && items.some((item) => of(item).length === 0) ? [[NONE, none, (item: T) => of(item).length === 0] as const] : []),
  ], menu)
}

export const MISSING: MissingColumn[] = ['birth_date', 'parent_name', 'mobile', 'school', 'address']

/** Status kartu, kelengkapan (AN-14), dan kolom yang kosong (AN-16). of: data anaknya, kosong kalau sudah dihapus. */
const recordFields = <T>(of: (item: T) => KidSummary | undefined) => {
  const on = (test: (kid: KidSummary) => boolean) => (item: T) => {
    const kid = of(item)
    return kid !== undefined && test(kid)
  }
  return {
    card: oneOf<T>('kartu', text.kids.card, CARD_FILTERS.map((id) => [id, text.kids.cards[id], on((kid) => cardStatus(kid) === id)] as const)),
    completeness: oneOf<T>('data', copy.completeness, (['lengkap', 'cukup', 'kurang'] as const).map((id) => [id, completenessText[id], on((kid) => kid.completeness === id)] as const)),
    missing: oneOf<T>(NONE, copy.missing, MISSING.map((column) => [column, copy.columns[column], on((kid) => kid.missing.includes(column))] as const)),
  }
}

/** AN-10 sampai AN-12, dan AN-16. */
export function kidFields(today: string, has: { groups: boolean; points: boolean; cards: boolean }, pairs: Shepherd[] | null): FilterField<KidSummary>[] {
  const { card, completeness, missing } = recordFields<KidSummary>((kid) => kid)
  return [
    ageField(today),
    exactAgeField(today),
    birthMonthField(),
    // AN-18
    oneOf<KidSummary>('status', text.kids.status, [
      ['tetap', text.kids.regular, (kid) => !kid.oneTime],
      ['sekali', text.kids.oneTime, (kid) => kid.oneTime],
    ]),
    ...(has.groups ? [groupField<KidSummary>()] : []),
    ...(has.points
      ? [
          { key: 'poin', label: text.profile.points, kind: 'number', unit: text.kids.points, of: (kid) => kid.points } satisfies FilterField<KidSummary>,
          oneOf<KidSummary>('gemar', text.profile.gemar, [
            ...(Object.keys(GEMAR_POINTS) as Gemar[]).map((value) => [value, value, (kid: KidSummary) => kid.gemar === value] as const),
            [NONE, text.profile.gemarNone, (kid) => kid.gemar === null],
          ]),
        ]
      : []),
    { key: 'hadir', label: copy.attended, kind: 'number', unit: 'kali', of: (kid) => kid.attended },
    percentField(),
    oneOf<KidSummary>('pernah', copy.ever, [
      ['ya', copy.everYes, (kid) => kid.last !== null],
      ['tidak', copy.everNo, (kid) => kid.last === null],
    ]),
    lastField(),
    ...(has.cards ? [card] : []),
    ...(pairs ? [shepherdField<KidSummary>(pairs)] : []),
    ...(has.cards ? [completeness] : []),
    missing,
    { key: 'terdaftar', label: copy.registered, kind: 'date', of: (kid) => kid.registered },
  ]
}
/** Dari yang lahir paling akhir. */
const youngest = byValue<Born & { name: string }>((kid) => kid.birthDate, 'turun', byName)
const oldest = byValue<Born & { name: string }>((kid) => kid.birthDate, 'naik', byName)
export const nameSort = <T extends { name: string }>(): SortOption<T> => ({ id: 'nama', label: text.filter.sorts.name, compare: byName })
export const ageSorts = <T extends Born & { name: string }>(): SortOption<T>[] => [
  { id: 'termuda', label: text.filter.sorts.youngest, compare: youngest },
  { id: 'tertua', label: text.filter.sorts.oldest, compare: oldest },
]
export const lastSort = <T extends { name: string; last: string | null }>(): SortOption<T> => ({ id: 'terakhir', label: text.filter.sorts.last, compare: byValue<T>((kid) => kid.last, 'turun', byName) })
export const percentSorts = <T extends { name: string } & Days>(): SortOption<T>[] => [
  { id: 'persen', label: text.filter.sorts.percentHigh, compare: byValue<T>((kid) => attendancePercent(kid.present, kid.possible), 'turun', byName) },
  { id: 'persen-rendah', label: text.filter.sorts.percentLow, compare: byValue<T>((kid) => attendancePercent(kid.present, kid.possible), 'naik', byName) },
]

export const kidSorts = (hasPoints: boolean): SortOption<KidSummary>[] => [
  nameSort(),
  { id: 'id', label: text.filter.sorts.id, compare: byText((kid) => kid.id) },
  { id: 'hadir', label: text.filter.sorts.most, compare: byValue<KidSummary>((kid) => kid.attended, 'turun', byName) },
  { id: 'hadir-sedikit', label: text.filter.sorts.least, compare: byValue<KidSummary>((kid) => kid.attended, 'naik', byName) },
  ...percentSorts<KidSummary>(),
  lastSort(),
  ...ageSorts<KidSummary>(),
  ...(hasPoints ? [{ id: 'poin', label: text.filter.sorts.points, compare: byValue<KidSummary>((kid) => kid.points, 'turun', byName) }] : []),
  { id: 'terdaftar', label: text.filter.sorts.registered, compare: byValue<KidSummary>((kid) => kid.registered, 'turun', byName) },
]

const hourOf = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60
const hourField = <T>(label: string, of: (item: T) => string | null): FilterField<T> => {
  const within = (from: number, to: number) => (item: T) => {
    const time = of(item)
    return time !== null && hourOf(time) >= from && hourOf(time) < to
  }
  return oneOf<T>('jam', label, [['pagi', copy.morning, within(0, 11)], ['siang', copy.noon, within(11, 15)], ['sore', copy.evening, within(15, 24)]])
}
const weekday = (date: string) => formatLongDate(date).split(',')[0]!
const WEEK = text.picker.weekdays.map(([, long]) => long as string)

/** Kegiatan yang sudah diberi statusnya sekarang. */
export type TimedService = Service & { status: ServiceStatus; /** LI-14, hanya MDL. */ report?: ServiceReportRow }
export const withStatus = (services: Service[], now: Date, reports?: ServiceReportRow[]): TimedService[] => {
  const of = new Map(reports?.map((report) => [report.serviceId, report]))
  return services.map((service) => ({ ...service, status: serviceStatus(service, now), report: of.get(service.id) }))
}
/** Kegiatan lama yang memakai laporan kertas tidak punya tanda apa pun. */
export const reportStatusOf = ({ report }: TimedService): ShownReport | null =>
  !report || (report.status === 'belum' && !report.late) ? null : report.status === 'draf' ? 'belum' : report.status
type ShownReport = Exclude<ReportStatus, 'draf'>

const REPORT_STATUSES = ['belum', 'menunggu', 'penyesuaian', 'ditandatangani'] as const

export function serviceFields(services: TimedService[]): FilterField<TimedService>[] {
  const months = [...new Set(services.map((service) => service.date.slice(0, 7)))].sort().reverse()
  const days = WEEK.filter((day) => services.some((service) => weekday(service.date) === day))
  return [
    oneOf<TimedService>('status', copy.status, (['live', 'upcoming', 'ended'] as const).map((id) => [text.services.statusId[id], text.services.status[id], (service: TimedService) => service.status === id] as const)),
    valuesField('nama', copy.service, services, (service) => [service.name], copy.anyService),
    oneOf<TimedService>('bulan', copy.month, months.map((month) => [month, monthTitle(month), (service: TimedService) => service.date.startsWith(month)] as const), copy.anyMonth),
    { key: 'tanggal', label: copy.date, kind: 'date', of: (service) => service.date, future: true },
    ...(days.length > 1 ? [oneOf<TimedService>('hari', copy.day, days.map((day) => [day.toLowerCase(), day, (service: TimedService) => weekday(service.date) === day] as const))] : []),
    hourField<TimedService>(copy.hour, (service) => service.time),
    { key: 'hadir', label: copy.present, kind: 'number', unit: 'anak', of: (service) => (service.status === 'upcoming' || service.mergedInto != null || (service.incomplete && service.present === 0) ? null : service.present) },
    // KG-11 dan KG-13
    ...(branch.features.incompleteAttendance ? [oneOf<TimedService>('kehadiran', copy.attendance, [
      ['lengkap', copy.complete, (service: TimedService) => service.status === 'ended' && !service.incomplete && !service.mergedInto],
      ['tidak-lengkap', copy.incomplete, (service: TimedService) => service.incomplete],
      ...(branch.features.mergedService ? [['digabung', copy.mergedService, (service: TimedService) => service.mergedInto != null] as const] : []),
    ] as const)] : []),
    ...(services.some((service) => reportStatusOf(service)) ? [oneOf<TimedService>('laporan', text.serviceReport.filter, REPORT_STATUSES.map((id) => [id, text.serviceReport.status[id], (service: TimedService) => reportStatusOf(service) === id] as const))] : []),
  ]
}
const byStart = (a: Service, b: Service) => a.time.localeCompare(b.time) || byName(a, b)
/** Yang belum mulai, digabung, atau kehadirannya tidak lengkap tidak bisa dibandingkan, jadi selalu di bawah. */
const presentOf = (service: TimedService) => (service.status === 'upcoming' || service.incomplete || service.mergedInto != null ? null : service.present)
export const SERVICE_SORTS: SortOption<TimedService>[] = [
  { id: 'terbaru', label: text.filter.sorts.newest, compare: (a, b) => b.date.localeCompare(a.date) || byStart(a, b) },
  { id: 'terlama', label: text.filter.sorts.oldestDate, compare: (a, b) => a.date.localeCompare(b.date) || byStart(a, b) },
  { id: 'ramai', label: text.filter.sorts.crowded, compare: byValue<TimedService>(presentOf, 'turun', (a, b) => b.date.localeCompare(a.date) || byStart(a, b)) },
  { id: 'sepi', label: text.filter.sorts.quiet, compare: byValue<TimedService>(presentOf, 'naik', (a, b) => b.date.localeCompare(a.date) || byStart(a, b)) },
]

export const usualField = (kids: FlockKid[]): FilterField<FlockKid> =>
  valuesField('ibadah', copy.usual, kids, (kid) => (kid.usual ? [kid.usual.name] : []), undefined, copy.noUsual)

export const batchField = (kids: FollowUpKid[]): FilterField<FollowUpKid> => {
  const batches = [...new Set(kids.map((kid) => kid.batch))].sort((a, b) => (b ?? 0) - (a ?? 0))
  return oneOf<FollowUpKid>('batch', text.followUp.batches, batches.map((batch) => [String(batch ?? NONE), batch === null ? text.followUp.noBatch : text.cards.batch(batch), (kid: FollowUpKid) => kid.batch === batch] as const))
}

/** GB-4: perbandingan antar kakak. */
export function flockFields(helpers: FlockHelper[]): FilterField<FlockHelper>[] {
  return [
    { key: 'anak', label: copy.kids, kind: 'number', unit: 'anak', of: (helper) => helper.kids },
    { key: 'umur', label: copy.averageAge, kind: 'number', unit: 'tahun', of: (helper) => helper.averageAge },
    percentField<FlockHelper>(copy.averagePercent),
    hourField<FlockHelper>(copy.averageHour, (helper) => helper.averageTime),
    valuesField('ibadah', copy.usual, helpers, (helper) => (helper.services[0] ? [helper.services[0].name] : []), copy.anyService),
    ...activeField(helpers),
  ]
}
export const FLOCK_SORTS: SortOption<FlockHelper>[] = [
  nameSort(),
  { id: 'anak', label: text.filter.sorts.kids, compare: byValue<FlockHelper>((helper) => helper.kids, 'turun', byName) },
  ...percentSorts<FlockHelper>(),
]

/** Hanya ada kalau memang ada yang tidak aktif. */
const activeField = <T extends { active: boolean }>(items: T[]): FilterField<T>[] =>
  items.some((item) => !item.active)
    ? [oneOf<T>('status', copy.status, [['aktif', text.helpers.activeChoice, (item) => item.active], ['tidak-aktif', text.helpers.inactive, (item) => !item.active]])]
    : []

/** Data pembina dengan pasukan dan jabatannya (PB-7). */
export type TeamHelper = HelperRecord & { memberships: Membership[]; faith?: HelperFaith | null }
const POSTS = ['koordinator', 'wakil', 'penggerak'] as const

/** places: semua pasukan dan ibadah yang belum punya pasukan, supaya koordinatornya bisa diatur walaupun belum ada anggotanya. */
/** PB-8: nilai yang tersimpan menjadi tulisan di layar. */
export const komText = (kom: string | null | undefined) => (kom === NOT_YET ? text.helpers.noKom : (kom ?? null))
export const coolText = (cool: string | null | undefined) => (cool === NOT_YET ? text.helpers.noCool : (cool ?? null))
export const baptismText = (baptized: boolean | null | undefined) => (baptized == null ? null : baptized ? text.helpers.baptized : text.helpers.notBaptized)
const listed = (value: string | null) => (value ? [value] : [])
/** Urutannya sama dengan pilihan di form. Yang tidak ada di sana ditaruh di belakang. */
const inOrder = (names: string[]) => {
  const place = (name: string) => (names.includes(name) ? names.indexOf(name) : names.length)
  return (a: string, b: string) => place(a) - place(b) || natural(a, b)
}

export function helperFields(helpers: TeamHelper[], hasRoster: boolean, places: string[] = [], hasFaith = false): FilterField<TeamHelper>[] {
  return [
    ...(hasRoster
      ? [
          valuesField('pasukan', text.helpers.teams, helpers, (helper) => helper.memberships.map((item) => item.team), undefined, text.helpers.noTeam, byTeam, places),
          oneOf<TeamHelper>('jabatan', text.helpers.post, [
            ...POSTS.map((post) => [post, text.serviceReport.posts[post], (helper: TeamHelper) => helper.memberships.some((item) => item.post === post)] as const),
            ['anggota', text.helpers.member, (helper) => helper.memberships.some((item) => item.post === null)],
          ]),
          oneOf<TeamHelper>('pelayanan', text.helpers.standing, [
            ...STANDINGS.map((id) => [id, text.helpers.standings[id], (helper: TeamHelper) => helper.standing === id] as const),
            [NONE, text.profile.missing, (helper) => helper.standing === null],
          ]),
        ]
      : []),
    ...(hasFaith
      ? [
          valuesField('kom', text.helpers.kom, helpers, (helper) => listed(komText(helper.faith?.kom)), undefined, text.profile.missing, inOrder([text.helpers.noKom, ...KOMS])),
          valuesField('baptisan', text.helpers.baptism, helpers, (helper) => listed(baptismText(helper.faith?.baptized)), undefined, text.profile.missing, inOrder([text.helpers.baptized])),
          valuesField('cool', text.helpers.cool, helpers, (helper) => listed(coolText(helper.faith?.cool)), undefined, text.profile.missing, inOrder([text.helpers.noCool, ...COOLS])),
        ]
      : []),
    ...activeField(helpers),
    birthMonthField<TeamHelper>(copy.birthday),
    oneOf<TeamHelper>('panggilan', text.helpers.nickname, [
      ['ada', text.helpers.hasNickname, (helper) => helper.nickname !== null],
      [NONE, text.profile.missing, (helper) => helper.nickname === null],
    ]),
    mobileField<TeamHelper>(copy.helperMobile),
  ]
}
export const HELPER_SORTS = [nameSort<TeamHelper>(), ...ageSorts<TeamHelper>()]

export type NamedAccount = Account & { name: string }
export const ACCOUNT_FIELDS: FilterField<NamedAccount>[] = [
  oneOf<NamedAccount>('status', copy.status, (['menunggu', 'aktif', 'nonaktif'] as const).map((id) => [id, text.accounts.statuses[id], (account: NamedAccount) => account.status === id] as const)),
  oneOf<NamedAccount>('peran', copy.role, (['pembina', 'superadmin'] as const).map((id) => [id, text.account.roles[id], (account: NamedAccount) => account.role === id] as const)),
  oneOf<NamedAccount>('pembina', copy.linked, [['ya', copy.isLinked, (account) => account.helperId !== null], ['tidak', copy.notLinked, (account) => account.helperId === null]]),
  { key: 'daftar', label: copy.requested, kind: 'date', of: (account) => jakartaDate(new Date(account.requestedAt)) },
  birthMonthField<NamedAccount>(copy.birthday),
]
export const ACCOUNT_SORTS: SortOption<NamedAccount>[] = [
  nameSort(),
  { id: 'terbaru', label: text.filter.sorts.requested, compare: byValue<NamedAccount>((account) => account.requestedAt, 'turun', byName) },
]

export const PAID_REASONS = ['hilang', 'rusak'] as const satisfies PaidReason[]
export const CARD_REASONS = [...PAID_REASONS, 'salah_nama'] as const satisfies CardReason[]
/** KR-5 */
/** Yang harus dibereskan dulu sebelum anaknya masuk batch. Umur didahulukan, karena yang lain tidak mengubahnya. */
export const blockedBy = (kid: Pick<WaitingCard, 'days' | 'old' | 'allowed'>, minDays: number) =>
  kid.old && !kid.allowed ? 'umur' : kid.days < minDays ? 'hadir' : 'data'
export const columnNames = (missing: MissingColumn[]) => missing.map((column) => copy.columns[column])

/** KR-5: anak yang belum masuk batch, menurut yang belum terpenuhi. */
export const notYetFields = (today: string, minDays: number, ageLimit: number): FilterField<WaitingCard>[] => [
  oneOf<WaitingCard>('alasan', copy.notInBatch, [
    ['data', text.cards.why.data, (kid) => blockedBy(kid, minDays) === 'data'],
    ['hadir', text.cards.why.hadir(minDays), (kid) => blockedBy(kid, minDays) === 'hadir'],
    ['umur', text.cards.why.umur(ageLimit), (kid) => blockedBy(kid, minDays) === 'umur'],
  ]),
  { key: 'hadir', label: copy.recent, kind: 'number', unit: 'kali', of: (kid) => kid.days },
  ageField<WaitingCard>(today),
  exactAgeField<WaitingCard>(today),
  oneOf<WaitingCard>(NONE, copy.missing, MISSING.filter((column) => column !== 'school').map((column) => [column, copy.columns[column], (kid: WaitingCard) => kid.missing.includes(column)] as const)),
]
export const waitingFields = (today: string): FilterField<WaitingCard>[] => [
  oneOf<WaitingCard>('jenis', copy.reason, [
    ['pertama', text.cards.filters.pertama, (kid) => kid.reason === null],
    ...CARD_REASONS.map((id) => [id, text.cards.again(text.cards.reasons[id]), (kid: WaitingCard) => kid.reason === id] as const),
  ]),
  { key: 'hadir', label: copy.recent, kind: 'number', unit: 'kali', of: (kid) => kid.days },
  ageField<WaitingCard>(today),
  exactAgeField<WaitingCard>(today),
  oneOf<WaitingCard>('bayar', copy.method, [
    ...(['cash', 'transfer'] as const).map((id) => [id, text.cards.methods[id], (kid: WaitingCard) => kid.paidWith === id] as const),
    ['gratis', text.cards.free, (kid) => kid.reason === 'salah_nama'],
  ]),
  { key: 'tanggal-bayar', label: copy.paidOn, kind: 'date', of: (kid) => kid.paidOn },
]
const mostDays: SortOption<WaitingCard> = { id: 'hadir', label: text.filter.sorts.most, compare: byValue<WaitingCard>((kid) => kid.days, 'turun', byName) }
export const WAITING_SORTS: SortOption<WaitingCard>[] = [
  nameSort(),
  mostDays,
  { id: 'hadir-sedikit', label: text.filter.sorts.least, compare: byValue<WaitingCard>((kid) => kid.days, 'naik', byName) },
  ...ageSorts<WaitingCard>(),
]
/** Yang paling sering hadir di atas, karena paling dekat ke batch berikutnya. */
export const NOT_YET_SORTS = [mostDays, ...WAITING_SORTS.filter((sort) => sort !== mostDays)]

type BatchKid = CardBatch['kids'][number]
/** KR-2 dan KR-6. Selama batch masih dicetak, belum ada kartu yang bisa diambil. */
export const batchKidFields = (printed: boolean): FilterField<BatchKid>[] => [
  ...(printed
    ? [oneOf<BatchKid>('status', copy.status, [
        ['belum', text.cards.notTakenYet, (kid) => !kid.delivered && kid.replacedBy === null],
        ['sudah', text.profile.delivered, (kid) => kid.delivered && kid.replacedBy === null],
        ['diganti', copy.replaced, (kid) => kid.replacedBy !== null],
      ])]
    : []),
  oneOf<BatchKid>('jenis', copy.reason, [
    ['pertama', text.cards.filters.pertama, (kid) => kid.reason === null],
    ...CARD_REASONS.map((id) => [id, text.cards.again(text.cards.reasons[id]), (kid: BatchKid) => kid.reason === id] as const),
  ]),
]
export const BATCH_SORTS: SortOption<BatchKid>[] = [nameSort(), { id: 'id', label: text.filter.sorts.id, compare: byText((kid) => kid.id) }]

/** KR-13 */
export const paymentFields = (payments: CardPayment[]): FilterField<CardPayment>[] => [
  valuesField('batch', copy.batch, payments, (payment) => (payment.batch ? [text.cards.batch(payment.batch.number)] : []), copy.anyBatch, text.cards.payments.noBatch),
  { key: 'tanggal', label: copy.paidOn, kind: 'date', of: (payment) => payment.paidOn },
  oneOf<CardPayment>('bayar', copy.method, (['cash', 'transfer'] as const).map((id) => [id, text.cards.methods[id], (payment: CardPayment) => payment.paidWith === id] as const)),
  oneOf<CardPayment>('masalah', copy.problem, PAID_REASONS.map((id) => [id, text.cards.reasons[id], (payment: CardPayment) => payment.reason === id] as const)),
  valuesField('oleh', copy.recordedBy, payments, (payment) => [staffName(payment.by, payment.actorRole)], copy.anyHelper),
  oneOf<CardPayment>('hitung', copy.counted, [['ya', copy.isCounted, (payment) => !payment.cancelled], ['tidak', copy.notCounted, (payment) => payment.cancelled]]),
]
/** Yang tidak masuk batch selalu paling bawah. */
const LAST = Number.MAX_SAFE_INTEGER
export const PAYMENT_SORTS: SortOption<CardPayment>[] = [
  { id: 'terbaru', label: text.filter.sorts.batchNew, compare: (a, b) => (b.batch?.number ?? 0) - (a.batch?.number ?? 0) || b.paidOn.localeCompare(a.paidOn) || b.id - a.id },
  { id: 'terlama', label: text.filter.sorts.batchOld, compare: (a, b) => (a.batch?.number ?? LAST) - (b.batch?.number ?? LAST) || a.paidOn.localeCompare(b.paidOn) || a.id - b.id },
]

/** GB-8 */
export const shepherdChangeFields = (changes: ShepherdChange[]): FilterField<ShepherdChange>[] => [
  oneOf<ShepherdChange>('jenis', copy.change, [
    ['mulai', text.flock.history.started, (change) => change.from === null],
    ['pindah', text.flock.history.moved, (change) => change.from !== null && change.to !== null],
    ['dilepas', text.flock.history.released, (change) => change.to === null],
  ]),
  valuesField('kakak', text.flock.shepherd, changes, (change) => [change.from, change.to].filter((name) => name !== null), copy.anyShepherd),
  { key: 'tanggal', label: copy.changedOn, kind: 'date', of: (change) => jakartaDate(new Date(change.at)) },
  valuesField('oleh', copy.changedBy, changes, (change) => [staffName(change.by, change.actorRole)], copy.anyHelper),
]
export const SHEPHERD_CHANGE_SORTS: SortOption<ShepherdChange>[] = [
  { id: 'terbaru', label: text.filter.sorts.newest, compare: (a, b) => b.at.localeCompare(a.at) || b.id - a.id },
  { id: 'terlama', label: text.filter.sorts.oldestDate, compare: (a, b) => a.at.localeCompare(b.at) || a.id - b.id },
]

/** PO-11: siapa saja yang ikut diperingkat. */
export const rankFields = (today: string): FilterField<KidSummary>[] =>
  kidFields(today, { groups: true, points: true, cards: false }, null).filter((field) => ['grup', 'umur', 'umur-tepat', 'poin', 'gemar'].includes(field.key))

/** Layar absen: hanya filter yang membantu menemukan anak dengan cepat. */
export const attendFields = (today: string, groups: boolean): FilterField<KidSummary>[] => [
  ...(groups ? [groupField<KidSummary>()] : []),
  ageField<KidSummary>(today),
  exactAgeField<KidSummary>(today),
  lastField<KidSummary>(),
]
/** visits: kegiatan lain yang dihadiri hari itu (AB-12), null kalau tidak ada. */
export const absentFields = (today: string, groups: boolean, visits: ReadonlyMap<string, string[]> | null): FilterField<KidSummary>[] => [
  ...(visits ? [oneOf<KidSummary>('lain', copy.elsewhere, [['tidak', copy.wentNowhere, (kid) => !visits.has(kid.id)], ['ya', copy.wentElsewhere, (kid) => visits.has(kid.id)]])] : []),
  ...attendFields(today, groups),
]
export const ABSENT_SORTS = [nameSort<KidSummary>(), lastSort<KidSummary>(), ...ageSorts<KidSummary>()]
/** kids: data anaknya, untuk menyaring yang diingatkan di AB-13 dan AB-14. */
export function presentFields(today: string, has: { groups: boolean; scan: boolean; cards: boolean }, kids: ReadonlyMap<string, KidSummary>): FilterField<ListedKid>[] {
  const { card, completeness, missing } = recordFields<ListedKid>((item) => kids.get(item.kidId))
  return [
    ...(has.groups ? [groupField<ListedKid>()] : []),
    ageField<ListedKid>(today),
    exactAgeField<ListedKid>(today),
    ...(has.scan ? [oneOf<ListedKid>('cara', copy.byMethod, (['Scan QR', 'Manual'] as const).map((id) => [id, copy.methods[id], (kid: ListedKid) => kid.method === id] as const))] : []),
    completeness,
    missing,
    ...(has.cards ? [card] : []),
  ]
}
export const PRESENT_SORTS: SortOption<ListedKid>[] = [
  { id: 'terbaru', label: text.filter.sorts.latest, compare: byValue<ListedKid>((kid) => kid.attendedAt, 'turun', byName) },
  nameSort(),
  { id: 'terlama', label: text.filter.sorts.earliest, compare: byValue<ListedKid>((kid) => kid.attendedAt, 'naik', byName) },
]

/** Jadwal pelayanan sebulan. Kuncinya berbeda dari bulan, tanggal, dan ibadah yang sudah dipakai di alamat halamannya. */
export function rosterFields(cells: RosterCell[]): FilterField<RosterCell>[] {
  const days = [...new Map(cells.map(({ day }) => [day.day, day])).values()]
  // Satu ibadah satu pilihan, walaupun jamnya berbeda di tanggal tertentu.
  const hours = new Map<string, Set<string>>()
  for (const { block } of cells) hours.set(block.name, (hours.get(block.name) ?? new Set()).add(block.time))
  const services = [...hours].map(([name, times]) => [name, [...times].sort()] as const).sort(([a, [x]], [b, [y]]) => x!.localeCompare(y!) || a.localeCompare(b, 'id'))
  const sections = [...new Set(cells.map(({ row }) => row.section))]
  return [
    oneOf<RosterCell>('keadaan', copy.cell, [
      ['kosong', copy.cellOpen, ({ items }) => items.length === 0],
      ['bermasalah', copy.cellProblem, ({ items }) => items.some((item) => item.problems.length > 0)],
      ['terisi', copy.cellFilled, ({ items }) => items.length > 0],
    ]),
    valuesField<RosterCell>('kakak', copy.helper, cells, ({ items }) => items.map((item) => item.name), copy.anyHelper),
    oneOf<RosterCell>('hari', copy.date, days.map((day) => [day.day, formatShortDate(day.day), (cell: RosterCell) => cell.day.day === day.day] as const)),
    oneOf<RosterCell>('layanan', copy.worship, services.map(([name, [time, ...others]]) => [name, others.length > 0 ? name : `${name}, ${dotted(time!)}`, (cell: RosterCell) => cell.block.name === name] as const), copy.anyWorship),
    oneOf<RosterCell>('bagian', copy.section, sections.map((name) => [name, name, (cell: RosterCell) => cell.row.section === name] as const)),
  ]
}
