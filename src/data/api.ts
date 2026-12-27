import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { Role } from '../domain/account'
import type { Completeness } from '../domain/kid'
import type { CountedCategory, Gemar, PointRow } from '../domain/points'
import { isErrorCode, type ErrorCode } from '../text/id'

export interface KidSummary {
  id: string
  name: string
  birthDate: string | null
  groupName: string | null
  cardPrinted: boolean
  cardDelivered: boolean
  completeness: Completeness
  /** AN-16: kolom yang belum diisi. Isinya sendiri tidak ikut dikirim. */
  missing: MissingColumn[]
  /** Tanggal terdaftar. */
  registered: string
  /** Terakhir hadir, di tahun mana pun. */
  last: string | null
  attended: number
  /** LP-3, di periode atau tahun yang dipilih. */
  present: number
  possible: number
  points: number
  gemar: Gemar | null
}
export type MissingColumn = 'birth_date' | 'parent_name' | 'mobile' | 'school' | 'address'
export interface KidInput {
  name: string
  birthDate: string | null
  groupName: string | null
  parentName: string | null
  mobile: string | null
  school: string | null
  address: string | null
}
export interface KidRecord extends KidInput {
  id: string
  cardPrinted: boolean
  cardDelivered: boolean
  completeness: Completeness
}
export interface KidDetail {
  kid: KidRecord
  points: PointRow | null
  attended: number
  days: { date: string; attended: { serviceId: string; name: string; time: string; method: Method }[] }[]
}
export interface ServiceInput {
  name: string
  date: string
  time: string
}
export interface Service extends ServiceInput {
  id: string
  scope: string
  locked: boolean
  present: number
}
export type Method = 'Scan QR' | 'Manual'
export interface PresentKid {
  kidId: string
  name: string
  birthDate: string | null
  groupName: string | null
  attendedAt: string
  method: Method
}
export interface ServiceAttendance {
  service: Service
  present: PresentKid[]
}
export interface MergePlan {
  moved: number
  duplicate: number
  before: number
  filled: ('birth_date' | 'parent_name' | 'mobile' | 'school' | 'address' | 'group_name' | 'shepherd')[]
  hasPoints: boolean
}
export interface PointEntry {
  id: number
  at: string
  /** Nama panggilan yang mencatat. Kosong kalau akunnya sudah tidak ada. */
  by: string | null
  role: Role | null
  category: CountedCategory | 'gemar'
  /** Kosong untuk GEMAR, yang dicatat lewat `before` dan `after`. */
  change: number | null
  reason: 'manual' | 'batal_absen' | 'nama_kegiatan' | 'hapus_kegiatan' | null
  service: string | null
  before: string | null
  after: string | null
}
export interface PeriodSummary {
  next: string
  services: number
  attendance: number
  kids: number
  points: number
  /** Kegiatan yang absennya sedang dibuka. */
  open: Service[]
  /** Kegiatan yang belum mulai, jadi pindah ke periode berikutnya. */
  moving: Service[]
}
/** LP-1. Jumlah anak menghitung setiap anak sekali per hari, per minggu, atau di seluruh rentangnya. */
export interface AttendanceReport {
  months: string[]
  through: string | null
  services: number
  days: number
  attendance: number
  kids: number
  average: number
  newKids: number
  weeks: { first: string; last: string; kids: number }[]
  byName: { name: string; held: number; attendance: number; average: number }[]
  registered: { month: string; kids: number }[]
  /** Nama kegiatan yang bisa dipilih di rentang ini (LP-6). */
  names: string[]
}
/** Rentang dan nama kegiatan yang dilaporkan. Kosong berarti seluruh periode atau tahun, dan semua kegiatan. */
export interface ReportFilter {
  from: string | null
  to: string | null
  names: string[]
}
export interface PointsReport {
  total: number
  kids: number
  categories: Record<CountedCategory | 'gemar', number>
  gemar: { value: Gemar | null; kids: number }[]
  groups: { name: string | null; kids: number; average: number }[]
}
/** LP-3 */
export interface KidDays {
  id: string
  present: number
  possible: number
}
export interface FollowUpKid extends KidDays {
  name: string
  birthDate: string | null
  parentName: string | null
  mobile: string | null
  last: string | null
  /** Nomor batch kartunya, kalau tercatat. */
  batch: number | null
}
export interface FollowUpList {
  through: string | null
  days: number
  never: FollowUpKid[]
  rare: FollowUpKid[]
  cards: FollowUpKid[]
}
/** Kosong berarti kartu pertama. */
export type CardReason = 'hilang' | 'rusak' | 'salah_nama'
/** KR-12: yang lain dikenai biaya cetak ulang. */
export type PaidReason = Exclude<CardReason, 'salah_nama'>
export type PaymentMethod = 'cash' | 'transfer'
export interface WaitingCard {
  id: string
  name: string
  birthDate: string | null
  /** Jumlah hari hadir dalam 2 bulan terakhir. */
  days: number
  /** Masuk batch berikutnya. */
  ready: boolean
  reason: CardReason | null
  paidOn: string | null
  paidWith: PaymentMethod | null
}
export interface CardOverview {
  nextNumber: number
  minDays: number
  waiting: WaitingCard[]
  batches: CardBatchSummary[]
}
export interface CardBatchSummary {
  id: string
  number: number
  createdAt: string
  /** Kosong selama batch-nya masih dicetak. */
  printedAt: string | null
  kids: number
  undelivered: number
}
export interface CardBatch {
  id: string
  number: number
  createdAt: string
  printedAt: string | null
  kids: { id: string; name: string; reason: CardReason | null; delivered: boolean; replacedBy: number | null }[]
}
export interface CardEvent {
  id: number
  at: string
  by: string | null
  actorRole: Role | null
  kind: 'dicetak' | 'dicetak_ulang' | 'diambil' | 'batal_diambil' | 'laporan_dibatalkan' | CardReason
  batchNumber: number | null
  fee: number | null
  paidOn: string | null
  paidWith: PaymentMethod | null
  /** Terisi kalau catatannya pindah dari data dobel yang digabung. */
  oldKidId: string | null
}
export interface KidCard {
  fee: number
  minDays: number
  nextNumber: number
  /** Kosong kalau tidak sedang menunggu kartu, atau kartunya sedang dicetak. */
  waiting: { days: number; ready: boolean } | null
  request: CardReason | null
  printing: { id: string; number: number } | null
  lastBatch: { id: string; number: number; printedAt: string } | null
  history: CardEvent[]
}
export type CardReport = { reason: 'salah_nama'; paidOn: null; paidWith: null } | { reason: PaidReason; paidOn: string; paidWith: PaymentMethod }
/** KR-13 */
export interface CardPayment {
  id: number
  /** Kosong kalau data anaknya sudah dihapus. */
  kidId: string | null
  name: string | null
  reason: PaidReason
  fee: number
  paidOn: string
  paidWith: PaymentMethod
  recordedAt: string
  by: string | null
  actorRole: Role | null
  cancelled: boolean
  /** Batch tempat kartu barunya dicetak. Kosong kalau laporannya dibatalkan, atau data anaknya dihapus sebelum kartunya dicetak. */
  batch: { number: number; started: boolean; printedAt: string | null } | null
}
export interface HelperInput {
  name: string
  mobile: string | null
  birthDate: string | null
  duties: string[]
  teams: string[]
  active: boolean
}
export interface HelperRecord extends HelperInput {
  id: string
}
export interface HelperDetail {
  helper: HelperRecord
  /** Mulai hari ini. */
  upcoming: { day: string; service: string; time: string; task: string; note: string | null }[]
  leaves: string[]
}
export interface Account {
  id: string
  me: boolean
  status: 'menunggu' | 'aktif' | 'nonaktif'
  role: Role
  email: string
  fullName: string
  nickname: string
  birthDate: string
  address: string
  requestedAt: string
  approved: boolean
  helperId: string | null
  helperName: string | null
}
/** GB-4: angka semua anak yang digembalakan satu kakak. */
export interface FlockHelper {
  id: string
  name: string
  active: boolean
  kids: number
  /** Anak yang tanggal lahirnya terisi. */
  aged: number
  averageAge: number | null
  /** GB-5: rata-rata jam mulai semua ibadah yang dihadiri anaknya. */
  averageTime: string | null
  /** Jumlah hari hadir semua anaknya, dan jumlah hari kegiatan sejak masing-masing terdaftar (LP-3). */
  present: number
  possible: number
  /** Yang paling sering dihadiri di urutan pertama. */
  services: { name: string; time: string; attendance: number }[]
}
export interface FlockKid extends KidDays {
  name: string
  birthDate: string | null
  parentName: string | null
  mobile: string | null
  last: string | null
  /** Ibadah yang paling sering dihadiri anak ini. */
  usual: { name: string; time: string } | null
}
export interface MyFlock {
  /** false kalau akunnya belum dihubungkan ke data pembina. */
  linked: boolean
  through: string | null
  kids: FlockKid[]
}
export interface FlockOverview {
  through: string | null
  helpers: FlockHelper[]
  unassigned: { id: string; name: string; birthDate: string | null }[]
}
export interface HelperFlock {
  through: string | null
  helper: FlockHelper
  kids: FlockKid[]
}
export interface Shepherd {
  kidId: string
  helperId: string
  helperName: string
}
/** GB-8 */
export interface ShepherdChange {
  id: number
  at: string
  by: string | null
  actorRole: Role | null
  /** Kosong kalau datanya sudah dihapus atau digabung. */
  kidId: string | null
  name: string
  from: string | null
  to: string | null
  cause: 'manual' | 'digabung' | 'anak_dihapus'
}
export interface MyRosterDay {
  day: string
  title: string | null
  dressCode: string | null
  note: string | null
  leave: boolean
  tasks: MyTask[]
}
export interface MyTask {
  serviceId: string
  service: string
  time: string
  section: string
  name: string
  /** Penjelasan nama tugasnya, misalnya untuk singkatan. */
  note: string | null
}
export interface MyRoster {
  /** false kalau akunnya belum dihubungkan ke data pembina. */
  linked: boolean
  days: MyRosterDay[]
}
export interface RosterDay {
  day: string
  /** JD-6: hari ini memakai jadwal khusus. */
  special: boolean
  title: string | null
  dressCode: string | null
  note: string | null
  /** ID pembina yang izin. */
  leaves: string[]
}
export interface RosterRow {
  id: string
  section: string
  name: string
  note: string | null
  duty: string | null
  removed: boolean
}
export interface RosterBlock {
  id: string
  name: string
  time: string
  team: string | null
  specialDate: string | null
  removed: boolean
  rows: RosterRow[]
}
export interface RosterEntry {
  rowId: string
  day: string
  helperId: string | null
  otherName: string | null
}
export type RosterPerson = Omit<HelperRecord, 'mobile' | 'birthDate'>
export interface Roster {
  /** JD-11: kapan terakhir diterbitkan. Null berarti masih draf. */
  publishedAt: string | null
  days: RosterDay[]
  blocks: RosterBlock[]
  entries: RosterEntry[]
  people: RosterPerson[]
}
/** NT-1: kakak yang akan dikabari kalau jadwalnya diterbitkan sekarang. */
export interface RosterNews {
  name: string
  /** Semua tugasnya dicabut. */
  removed: boolean
  /** Sudah menyalakan notifikasi. */
  reached: boolean
}
export interface PushSettings {
  /** false kalau akunnya belum dihubungkan ke data pembina, jadi tidak ada jadwal untuk diingatkan. */
  linked: boolean
  on: boolean
  silent: boolean
  jadwal: boolean
  besok: boolean
  doa: boolean
  laporan: boolean
}
export type NoticeChoices = Pick<PushSettings, 'jadwal' | 'besok' | 'doa' | 'laporan'>
/** 'belum' berarti belum pernah diisi sama sekali. */
export type ReportStatus = 'belum' | 'draf' | 'menunggu' | 'penyesuaian' | 'ditandatangani'
export type ReportPost = 'koordinator' | 'wakil' | 'penggerak'
/** LI-7: jabatan akun ini di satu laporan ibadah. */
export type ReportRole = ReportPost | 'superadmin' | 'pencatat'
export interface Servant {
  /** null untuk nama di luar daftar pembina. */
  id: string | null
  name: string
}
export interface ReportClass {
  name: string
  kids: number | null
  lesson: string
  activity: string
}
export interface ReportTask {
  section: string
  name: string
  note: string | null
  /** Nama di jadwal. */
  planned: Servant[]
  served: Servant[]
}
/** Nama kolomnya sama dengan yang tersimpan di database. */
export interface ReportContent {
  classes: ReportClass[]
  tasks: ReportTask[]
  /** Anak di ibadah raya (LI-4). */
  hall: number | null
  companions: number | null
  receiver: string
  remarks: string
}
export interface ServiceReport {
  service: Service
  /** null kalau akun ini bukan pengurus laporannya. */
  role: ReportRole | null
  status: ReportStatus
  version: number
  /** null kalau akun ini baru boleh melihatnya setelah ditandatangani (LI-12). */
  content: ReportContent | null
  /** Hanya terisi untuk superadmin, termasuk koordinator dan wakilnya (LI-12). */
  offering: number | null
  offeringFilled: boolean
  /** Yang masih perlu disesuaikan. */
  note: string | null
  updatedAt: string | null
  updatedBy: string | null
  submittedAt: string | null
  submittedBy: string | null
  /** Akun ini yang mengirimnya. */
  mine: boolean
  signedAt: string | null
  signer: { name: string; post: ReportRole; strokes?: string } | null
}
export interface ServiceReportDetail extends ServiceReport {
  team: { name: string; post: ReportPost | 'pencatat'; /** Punya akun aktif. */ reached: boolean }[]
  events: { id: number; at: string; by: string | null; action: 'dikirim' | 'ditandatangani' | 'penyesuaian'; note: string | null }[]
  people: { id: string; name: string; duties: string[] }[]
  /** Tanda tangan akun ini yang sudah tersimpan. */
  signature: string | null
}
export interface ServiceReportRow {
  serviceId: string
  name: string
  date: string
  time: string
  status: ReportStatus
  /** LI-14: absennya sudah ditutup dan laporannya belum ditandatangani. */
  late: boolean
  /** Anak yang diabsen di aplikasi. */
  present: number
  /** null sampai laporannya ditandatangani. */
  numbers: {
    kids: number
    hall: number | null
    companions: number
    helpers: number
    offering: number | null
    signer: string
    changes: { task: string; planned: string[]; served: string[] }[]
  } | null
}
export interface ReportAlert {
  serviceId: string
  name: string
  date: string
  time: string
  status: ReportStatus
  note: string | null
}
export interface ReportPosts {
  services: string[]
  posts: { service: string; post: ReportPost; helperId: string; name: string; reached: boolean }[]
}
export interface PushDevice {
  endpoint: string
  p256dh: string
  auth: string
  silent: boolean
  label: string
}
export type RecordOutcome =
  | { result: 'recorded' | 'already'; attendedAt: string }
  | { result: 'closed' | 'locked' | 'unknown_kid' | 'unknown_service' }

/** Kesalahan yang teksnya sudah disiapkan untuk petugas. */
export class AppError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code)
  }
}

export function codeOf(error: PostgrestError, status: number): ErrorCode {
  if (status === 0) return 'offline'
  if (error.message.includes('services_no_duplicate')) return 'kegiatan_dobel'
  if (error.message.includes('helpers_no_duplicate')) return 'pembina_dobel'
  if (error.message.includes('roster_entries_helper')) return 'pembina_terjadwal'
  if (error.message.includes('shepherds_helper')) return 'pembina_menggembalakan'
  if (error.message.includes('profiles_one_per_helper')) return 'pembina_sudah_punya_akun'
  if (isErrorCode(error.message)) return error.message
  if (error.code === 'PGRST116') return 'sudah_tidak_ada'
  return error.code === '42501' ? 'tidak_punya_akses' : 'unknown'
}

/** Absen dan poin dicoba lagi lebih cepat daripada batas umum di lib/supabase. */
const SEND_LIMIT_MS = 10_000
/** Sidik jari isi daftar yang sudah ada di HP. Daftar yang diubah di HP menjadi objek baru, jadi tidak punya sidik jari lagi. */
const versions = new WeakMap<object, string>()
export const versionOf = (list: unknown) => (typeof list === 'object' && list ? versions.get(list) : undefined)
export function markVersion<T>(list: T, version: string | undefined): T {
  if (version && typeof list === 'object' && list) versions.set(list, version)
  return list
}

const camel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())
/** Nama kolomnya itu-itu saja, sedangkan barisnya bisa ribuan. */
const columns = new Map<string, string>()
const column = (key: string) => {
  let name = columns.get(key)
  if (name === undefined) columns.set(key, (name = camel(key)))
  return name
}
const snake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
export function toApp(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toApp)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [column(key), toApp(item)]))
}
const toRow = (input: object) => Object.fromEntries(Object.entries(input).map(([key, value]) => [snake(key), value as unknown]))
const reportArgs = (scope: string, { from, to, names }: ReportFilter) => ({ p_scope: scope, p_from: from, p_to: to, p_names: names.length > 0 ? names : null })
const HELPER_COLUMNS = 'id,name,mobile,birth_date,duties,teams,active'
const serviceRow = (input: ServiceInput) => ({ name: input.name, service_date: input.date, start_time: input.time })

export function createApi(client: SupabaseClient) {
  async function send<T>(request: PromiseLike<{ data: unknown; error: PostgrestError | null; status: number }>): Promise<T> {
    const { data, error, status } = await request
    if (error) throw new AppError(codeOf(error, status))
    return toApp(data) as T
  }
  const call = <T>(name: string, args: object = {}) => send<T>(client.rpc(name, args))
  /** Isi daftar hanya dikirim kalau berbeda dari `old`. Kalau sama, `old` yang dikembalikan. */
  async function changed<T>(list: 'kids' | 'services' | 'attendance' | 'elsewhere', key: string, old: T | undefined): Promise<T> {
    const answer = await call<{ version: string; data?: T }>('changed_list', { p_list: list, p_key: key, p_seen: versionOf(old) ?? null })
    return 'data' in answer ? markVersion(answer.data as T, answer.version) : (old as T)
  }

  // Setiap perubahan meminta barisnya kembali. Kalau tidak ada baris yang berubah, hasilnya kesalahan (X-9).
  return {
    /** scopes null berarti akun ini sudah tidak punya peran. */
    context: () => call<{ now: string; activePeriod: string | null; pendingAccounts: number | null; scopes: string[] | null }>('app_context'),
    kids: (scope: string, old?: KidSummary[]) => changed('kids', scope, old),
    kid: (id: string, scope: string) => call<KidDetail | null>('kid_detail', { p_kid_id: id, p_scope: scope }),
    /** requestId sama untuk satu formulir, jadi mengirim ulang setelah jawabannya hilang tidak membuat anak kedua. */
    addKid: async (input: KidInput, requestId: string) => {
      const added = await client.from('kids').insert({ ...toRow(input), request_id: requestId }).select('id').single()
      if (!added.error?.message.includes('kids_request')) return send<{ id: string }>(Promise.resolve(added))
      return send<{ id: string }>(client.from('kids').update(toRow(input)).eq('request_id', requestId).select('id').single())
    },
    changeKid: (id: string, changes: Partial<KidRecord>) =>
      send<{ id: string }>(client.from('kids').update(toRow(changes)).eq('id', id).select('id').single()),
    kidDeletePreview: (id: string) => call<{ attendance: number; points: number }>('kid_delete_preview', { p_kid_id: id }),
    deleteKid: (id: string) => send<{ id: string }>(client.from('kids').delete().eq('id', id).select('id').single()),
    mergePreview: (keep: string, remove: string) => call<MergePlan>('merge_preview', { p_keep: keep, p_remove: remove }),
    merge: (keep: string, remove: string, plan: MergePlan) =>
      call<null>('merge_kids', { p_keep: keep, p_remove: remove, p_moved: plan.moved, p_duplicate: plan.duplicate }),

    cards: () => call<CardOverview>('card_overview'),
    cardBatch: (id: string) => call<CardBatch | null>('card_batch', { p_id: id }),
    kidCard: (kidId: string) => call<KidCard>('kid_card', { p_kid_id: kidId }),
    /** Semua anak yang siap ikut dicetak. Hasilnya ID batch baru. */
    startBatch: (kids: number) => call<string>('start_card_batch', { p_kids: kids }),
    markBatchPrinted: (id: string, kids: number) => call<null>('mark_batch_printed', { p_id: id, p_kids: kids }),
    removeFromBatch: (id: string, kidId: string) => call<null>('remove_from_batch', { p_id: id, p_kid_id: kidId }),
    cancelBatch: (id: string) => call<null>('cancel_card_batch', { p_id: id }),
    reportCard: (kidId: string, { reason, paidOn, paidWith }: CardReport) =>
      call<null>('report_card', { p_kid_id: kidId, p_reason: reason, p_paid_on: paidOn, p_paid_with: paidWith }),
    cancelCardReport: (kidId: string) => call<null>('cancel_card_report', { p_kid_id: kidId }),
    cardPayments: () => call<CardPayment[]>('card_payment_list'),

    today: () => call<{ services: Service[]; uniqueKids: number }>('today_overview'),
    services: (scope: string, old?: Service[]) => changed('services', scope, old),
    addService: (input: ServiceInput) =>
      send<{ id: string; scope: string }>(client.from('services').insert(serviceRow(input)).select('id,scope').single()),
    changeService: (id: string, input: ServiceInput) =>
      send<{ id: string; scope: string }>(client.from('services').update(serviceRow(input)).eq('id', id).select('id,scope').single()),
    deleteService: (id: string) => send<{ id: string }>(client.from('services').delete().eq('id', id).select('id').single()),

    attendance: (serviceId: string, old?: ServiceAttendance | null) => changed('attendance', serviceId, old),
    attendedElsewhere: (serviceId: string, old?: { kidId: string; name: string; time: string }[]) => changed('elsewhere', serviceId, old),
    record: (serviceId: string, kidId: string, method: Method, secondsAgo: number) =>
      send<RecordOutcome>(
        client
          .rpc('record_attendance', { p_service_id: serviceId, p_kid_id: kidId, p_method: method, p_seconds_ago: secondsAgo })
          .abortSignal(AbortSignal.timeout(SEND_LIMIT_MS)),
      ),
    cancel: (serviceId: string, kidId: string) =>
      send<boolean>(
        client.rpc('cancel_attendance', { p_service_id: serviceId, p_kid_id: kidId }).abortSignal(AbortSignal.timeout(SEND_LIMIT_MS)),
      ),

    adjustPoints: (kidId: string, period: string, category: CountedCategory, delta: number) =>
      send<PointRow>(
        client
          .rpc('adjust_points', { p_kid_id: kidId, p_period: period, p_category: snake(category), p_delta: delta })
          .abortSignal(AbortSignal.timeout(SEND_LIMIT_MS)),
      ),
    setGemar: (kidId: string, period: string, gemar: Gemar | null) =>
      send<PointRow>(
        client.rpc('set_gemar', { p_kid_id: kidId, p_period: period, p_gemar: gemar }).abortSignal(AbortSignal.timeout(SEND_LIMIT_MS)),
      ),
    pointHistory: async (kidId: string, period: string) =>
      (await call<PointEntry[]>('point_history', { p_kid_id: kidId, p_period: period })).map((entry) => ({
        ...entry,
        category: camel(entry.category) as PointEntry['category'],
      })),
    attendanceReport: (scope: string, filter: ReportFilter) => call<AttendanceReport>('attendance_report', reportArgs(scope, filter)),
    kidDays: (scope: string, filter: ReportFilter) => call<KidDays[]>('kid_days_report', reportArgs(scope, filter)),
    pointsReport: (period: string) => call<PointsReport>('points_report', { p_period: period }),
    followUp: (scope: string) => call<FollowUpList>('follow_up', { p_scope: scope }),

    helpers: async () =>
      (await send<HelperRecord[]>(client.from('helpers').select(HELPER_COLUMNS))).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    helper: (id: string) => call<HelperDetail | null>('helper_detail', { p_id: id }),
    addHelper: (input: HelperInput) => send<{ id: string }>(client.from('helpers').insert(toRow(input)).select('id').single()),
    changeHelper: (id: string, changes: Partial<HelperInput>) =>
      send<{ id: string }>(client.from('helpers').update(toRow(changes)).eq('id', id).select('id').single()),
    deleteHelper: (id: string) => send<{ id: string }>(client.from('helpers').delete().eq('id', id).select('id').single()),

    accounts: () => call<Account[]>('account_list'),
    /** Tanpa helperId, dibuatkan data pembina baru bernama helperName. */
    approveAccount: (id: string, role: Role, helperId: string | null, helperName: string | null) =>
      call<null>('approve_account', { p_id: id, p_role: role, p_helper_id: helperId, p_helper_name: helperName }),
    changeAccount: (id: string, role: Role, helperId: string | null) =>
      call<null>('change_account', { p_id: id, p_role: role, p_helper_id: helperId }),
    setAccountOpen: (id: string, open: boolean) => call<null>('set_account_open', { p_id: id, p_open: open }),

    myFlock: () => call<MyFlock>('my_flock'),
    flockOverview: () => call<FlockOverview>('flock_overview'),
    helperFlock: (helperId: string) => call<HelperFlock | null>('helper_flock', { p_helper_id: helperId }),
    shepherds: () => call<Shepherd[]>('shepherd_list'),
    /** kidId null berarti riwayat semua anak. */
    shepherdHistory: (kidId: string | null) => call<ShepherdChange[]>('shepherd_history', { p_kid_id: kidId }),
    /** Anak yang sudah punya gembala lain langsung pindah ke helperId. */
    changeFlock: (helperId: string, add: string[], remove: string[]) =>
      call<null>('change_flock', { p_helper_id: helperId, p_add: add, p_remove: remove }),

    myRoster: () => call<MyRoster>('my_roster'),
    roster: (month: string) => call<Roster>('roster_month', { p_month: month }),
    rosterNews: (month: string) => call<RosterNews[]>('roster_news', { p_month: month }),
    publishRoster: (month: string) => call<null>('publish_roster', { p_month: month }),
    setCell: (rowId: string, day: string, helperIds: string[], otherNames: string[]) =>
      call<null>('set_roster_cell', { p_row_id: rowId, p_day: day, p_helper_ids: helperIds, p_other_names: otherNames }),
    /** Tanpa blockId, semua ibadah di tanggal itu disalin. Hasilnya jumlah tugas yang terisi. */
    copyDay: (from: string, to: string, blockId: string | null) =>
      call<number>('copy_roster_day', { p_from: from, p_to: to, p_block_id: blockId }),
    saveDay: (day: Omit<RosterDay, 'special'>) =>
      call<null>('save_roster_day', { p_day: day.day, p_title: day.title, p_dress_code: day.dressCode, p_note: day.note, p_leaves: day.leaves }),
    addSpecialDay: (day: string, title: string) => call<null>('add_special_day', { p_day: day, p_title: title }),
    removeSpecialDay: (day: string) => call<null>('remove_special_day', { p_day: day }),
    saveBlock: (block: { id: string | null; name: string; time: string; team: string | null; specialDate: string | null; copyFrom: string | null }) =>
      call<string>('save_roster_block', {
        p_id: block.id, p_name: block.name, p_time: block.time, p_team: block.team, p_special_date: block.specialDate, p_copy_from: block.copyFrom,
      }),
    saveRow: (row: { id: string | null; blockId: string; section: string; name: string; note: string | null; duty: string | null }) =>
      call<string>('save_roster_row', {
        p_id: row.id, p_block_id: row.blockId, p_section: row.section, p_name: row.name, p_note: row.note, p_duty: row.duty,
      }),
    moveRow: (id: string, up: boolean) => call<null>('move_roster_row', { p_id: id, p_up: up }),
    removeRow: (id: string) => call<null>('remove_roster_row', { p_id: id }),
    removeBlock: (id: string) => call<null>('remove_roster_block', { p_id: id }),

    pushSettings: (endpoint: string | null) => call<PushSettings>('push_settings', { p_endpoint: endpoint }),
    savePushDevice: ({ endpoint, p256dh, auth, silent, label }: PushDevice) =>
      call<null>('save_push_device', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_silent: silent, p_label: label }),
    removePushDevice: (endpoint: string) => call<null>('remove_push_device', { p_endpoint: endpoint }),
    saveNoticeChoices: ({ jadwal, besok, doa, laporan }: NoticeChoices) =>
      call<null>('save_notice_choices', { p_jadwal: jadwal, p_besok: besok, p_doa: doa, p_laporan: laporan }),
    sendSampleNotice: (endpoint: string) => call<null>('send_sample_notice', { p_endpoint: endpoint }),

    serviceReport: (serviceId: string) => call<ServiceReportDetail | null>('service_report', { p_service_id: serviceId }),
    dayServiceReports: (day: string) => call<ServiceReport[]>('day_service_reports', { p_day: day }),
    serviceReportRows: (scope: string) => call<ServiceReportRow[]>('service_report_rows', { p_scope: scope }),
    reportAlerts: () => call<ReportAlert[]>('report_alerts'),
    /** offering null berarti jumlahnya tidak diganti. Hasilnya versi yang baru. */
    saveServiceReport: (serviceId: string, version: number, content: ReportContent, offering: number | null) =>
      call<number>('save_service_report', { p_service_id: serviceId, p_version: version, p_content: content, p_offering: offering }),
    submitServiceReport: (serviceId: string, version: number) => call<null>('submit_service_report', { p_service_id: serviceId, p_version: version }),
    /** strokes null berarti memakai tanda tangan yang sudah tersimpan. */
    signServiceReport: (serviceId: string, version: number, strokes: string | null) =>
      call<null>('sign_service_report', { p_service_id: serviceId, p_version: version, p_strokes: strokes }),
    adjustServiceReport: (serviceId: string, version: number, note: string) =>
      call<null>('adjust_service_report', { p_service_id: serviceId, p_version: version, p_note: note }),
    reportPosts: () => call<ReportPosts>('report_post_list'),
    setReportPosts: (service: string, posts: Record<ReportPost, string[]>) =>
      call<null>('set_report_posts', { p_service_name: service, p_koordinator: posts.koordinator, p_wakil: posts.wakil, p_penggerak: posts.penggerak }),

    periodSummary: (period: string) => call<PeriodSummary>('period_summary', { p_period: period }),
    /** Hasilnya nama periode yang baru dibuka. */
    closePeriod: (period: string) => call<string>('close_period', { p_period: period }),
  }
}
export type Api = ReturnType<typeof createApi>
