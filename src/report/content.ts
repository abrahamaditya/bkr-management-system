// Isi laporan disusun sekali di sini, lalu dipakai layar, PDF, dan Excel. Jadi angkanya selalu sama.
import type { FollowUpList, FormerKid, KidDays, KidSummary, PointsReport, ReportFilter, ServiceReportRow } from '../data/api'
import { groupLook } from '../components/groupLook'
import { serviceLook } from '../components/serviceLook'
import type { Tint } from '../config/menu'
import { AGE_RANGES, ageOn, ageRangeOf } from '../domain/age'
import { GROUPS, NO_GROUP, type Completeness } from '../domain/kid'
import { COUNTED_CATEGORIES, GEMAR_POINTS, type Gemar } from '../domain/points'
import { rupiah } from '../domain/payments'
import { attendancePercent, timesRanges } from '../domain/report'
import { formatMediumDate, formatShortDate } from '../domain/time'
import { categoryText, completenessText, text } from '../text/id'

/** Warna grafik di layar. quiet untuk yang belum diisi atau belum dikerjakan. */
export type Tone = Tint | 'quiet'
export interface Mark {
  label: string
  tone?: Tone
  value: number
  shown: string
  note?: string
  /** Daftar anak di balik angka ini. */
  to?: string
  /** ID anak atau kakaknya, kalau barisnya satu orang. */
  id?: string
  /** Peringkatnya di daftar yang paling sering. */
  rank?: number
  /** Rentang kali hadir. Daftar anaknya bisa dibuka. */
  range?: [number, number]
  /** FU-1: daftar anaknya bisa dibuka. */
  list?: FollowUpId
  /** Nama pendek untuk grafik yang sempit. */
  short?: string
}
/** Satu garis kecil untuk satu ibadah. */
export interface Series {
  name: string
  tone: Tone
  average: string
  note: string
  dates: string[]
  values: number[]
}
export type Cell = string | number | null
export interface Section {
  /** Dipakai untuk mengingat susunan yang dipilih kakak. */
  id: string
  title: string
  /** Satu baris di bawah judulnya. */
  about?: string
  tint: Tint
  /** Angkanya bagian dari satu jumlah, jadi bisa digambar sebagai lingkaran. */
  whole?: boolean
  /** Setiap angkanya milik satu kegiatan. */
  byService?: boolean
  /** 'steps' baris pendek untuk urutan angka. 'people' daftar nama. 'table' tidak digambar sebagai grafik, di layar isinya ditulis sebagai daftar. */
  kind: 'weeks' | 'months' | 'bars' | 'steps' | 'trends' | 'people' | 'table'
  marks: Mark[]
  /** Garis tren ikut digambar. */
  trend?: boolean
  series?: Series[]
  /** LP-5: berisi nama anak, jadi tidak pernah masuk PDF. */
  kids?: boolean
  /** Tulisan kalau belum ada isinya. */
  empty?: string
  /** Tanggal setiap titik di grafik garis. */
  dates?: string[]
  columns: string[]
  rows: Cell[][]
  /** Isi Excel, kalau lebih lengkap daripada tabel di layar. */
  sheet?: { columns: string[]; rows: Cell[][] }
}
export interface Stat {
  label: string
  value: number
  shown: string
}
export interface Part {
  /** Keterangan yang harus ikut di Excel juga. Di layar dan PDF sudah ada di note. */
  remark?: string
  title: string
  note?: string
  stats?: Stat[]
  /** Angka yang di layar sudah tertulis di note. */
  more?: Stat[]
  /** Angka utamanya di layar, kalau tidak ada stats. */
  lead?: { stat: Stat; note: string }
  sections: Section[]
}

export const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
export const oneDecimal = (value: number) => Math.round(value * 10) / 10
/** 27 Des 2026, supaya muat satu baris di tabel PDF. */
const shortWithYear = (date: string) => `${formatShortDate(date)} ${date.slice(0, 4)}`
const t = text.report
export const stat = (label: string, value: number, shown = number.format(value)): Stat => ({ label, value, shown })
export const mark = (label: string, value: number, more: Partial<Mark> = {}): Mark => ({ label, value, shown: number.format(value), ...more })
/** Urutannya sudah diperiksa: dua warna yang bersebelahan tetap berbeda untuk yang buta warna. */
const TONES: Tone[] = ['blue', 'amber', 'purple', 'green', 'pink', 'cyan']
const groupTone = (name: string | null): Tone => groupLook(name)?.tint ?? 'quiet'
export const bars = (id: string, tint: Tint, title: string, column: string, unit: string, marks: Mark[], more: Partial<Section> = {}): Section => ({
  id,
  tint,
  title,
  kind: 'bars',
  marks,
  columns: [column, unit],
  rows: marks.map((item) => [item.label, item.value]),
  ...more,
})

/** Banyaknya orang di setiap rentang. times: kali hadir atau kali melayani setiap orang. */
export function rangesSection(id: string, times: number[], withZero: boolean, { title, column, unit }: { title: string; column: string; unit: string }): Section {
  const counted = withZero ? times : times.filter((n) => n > 0)
  const ranges: [number, number][] = [...(withZero ? [[0, 0] as [number, number]] : []), ...timesRanges(Math.max(0, ...times))]
  return bars(id, 'purple', title, column, unit, ranges.map(([from, to]) => {
    const n = counted.filter((value) => value >= from && value <= to).length
    return mark(t.range(from, to), n, { tone: to === 0 ? 'quiet' : 'purple', range: [from, to], note: `${number.format((n / Math.max(1, counted.length)) * 100)}%` })
  }))
}

export const monthName = (month: string, withYear: boolean) =>
  `${text.months[Number(month.slice(5)) - 1]}${withYear ? ` ${month.slice(0, 4)}` : ''}`

export function pointsPart(points: PointsReport, period: string): Part {
  const group = (name: string | null) => points.groups.find((item) => item.name === name)
  const rated = (value: Gemar | null) => points.gemar.find((item) => item.value === value)?.kids ?? 0
  return {
    title: t.pointsTitle(period),
    note: t.pointsNote(number.format(points.total), points.kids),
    lead: { stat: stat(t.pointsLead, points.total), note: t.pointsFrom(points.kids) },
    sections: [
      bars('kategori', 'purple', t.categories, t.columns.category, text.profile.points, [
        ...COUNTED_CATEGORIES.map((category, i) => mark(categoryText[category], points.categories[category], { tone: TONES[i]! })),
        mark(text.profile.gemar, points.categories.gemar, { tone: 'cyan' }),
      ], { whole: true }),
      bars(
        'poin-grup',
        'green',
        t.groupPoints,
        text.kids.group,
        t.columns.averagePoints,
        [...GROUPS, null].flatMap((name) => {
          const found = group(name)
          return found ? [mark(name ?? text.kids.noGroup, found.average, { tone: groupTone(name), note: text.kids.count(found.kids) })] : []
        }),
      ),
      bars('gemar', 'cyan', t.gemar, text.profile.gemar, t.columns.kids, [
        ...(Object.keys(GEMAR_POINTS) as Gemar[]).map((value, i) => mark(value, rated(value), { tone: TONES[i]! })),
        mark(text.profile.gemarNone, rated(null), { tone: 'quiet' }),
      ], { whole: true }),
    ],
  }
}

const OLDEST = 15
/** Satu baris untuk setiap umur, dari yang termuda sampai yang tertua. Yang belum diisi di paling bawah. */
export function agesSection(id: string, title: string, kids: { birthDate: string | null }[], today: string): Section {
  const counts = new Map<number, number>()
  for (const kid of kids) {
    const years = ageOn(kid.birthDate, today)?.years
    const key = years === undefined ? -1 : Math.min(OLDEST, years)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const known = [...counts.keys()].filter((years) => years >= 0)
  const [first, last] = [Math.min(...known), Math.max(...known)]
  const marks = known.length === 0 ? [] : Array.from({ length: last - first + 1 }, (_, i) => {
    const years = first + i
    return mark(years === OLDEST ? text.age.oldest(OLDEST) : text.age.years(years), counts.get(years) ?? 0, { short: years === OLDEST ? `${OLDEST}+` : String(years) })
  })
  if (counts.has(-1)) marks.push(mark(text.age.unknown, counts.get(-1)!, { tone: 'quiet', short: t.blank }))
  return { ...bars(id, 'green', title, text.report.columns.age, t.columns.kids, marks), kind: 'steps' }
}
/** LP-10: umur dalam tahun penuh, tanpa yang tanggal lahirnya kosong. Null kalau semuanya kosong. */
export function averageAge(kids: { birthDate: string | null }[], today: string): number | null {
  const ages = kids.flatMap((kid) => ageOn(kid.birthDate, today)?.years ?? [])
  return ages.length === 0 ? null : oneDecimal(ages.reduce((sum, years) => sum + years, 0) / ages.length)
}
export const ageStat = (kids: { birthDate: string | null }[], today: string): Stat[] => {
  const age = averageAge(kids, today)
  return age === null ? [] : [stat(t.stats.age, age, t.years(number.format(age)))]
}

export const FOLLOW_UPS = ['never', 'rare', 'cards'] as const
export type FollowUpId = (typeof FOLLOW_UPS)[number]
/** FU-1. about: ditulis kalau halamannya sedang dipersempit, karena hitungannya tetap sepanjang tahun (FU-3). */
export const attentionSection = (data: FollowUpList, about?: string): Section[] =>
  data.days === 0
    ? []
    : [
        bars('perhatian', 'amber', t.attention, t.attention, t.columns.kids, (['never', 'rare'] as const).map((id, i) =>
          mark(text.followUp.labels[id], data[id].length, { tone: (['pink', 'amber'] as const)[i], list: data[id].length > 0 ? id : undefined }),
        ), { about }),
      ]

/** cards: MDL, yang datanya ditagih lengkap (AN-14). */
type HasData = { groups: boolean; cards: boolean }
const ageless = (kids: KidSummary[], today: string) => kids.filter((kid) => ageRangeOf(kid.birthDate, today) === null).length

/** Umur, kelengkapan, dan grup semua anak hari ini. narrowed: halamannya sedang dipersempit, jadi ditulis bahwa bagian ini tetap semua anak. */
export function kidsSections(kids: KidSummary[], today: string, has: HasData, narrowed = false): Section[] {
  const count = (test: (kid: KidSummary) => boolean) => kids.filter(test).length
  const unknown = ageless(kids, today)
  const ungrouped = count((kid) => !kid.groupName)
  const about = narrowed ? t.everyKid : undefined
  const age = averageAge(kids, today)
  const average = age === null ? null : t.averageAge(number.format(age))
  return [
    { ...agesSection('umur-tahun', t.ages, kids, today), about: about && average ? `${about}, ${average.toLowerCase()}` : (about ?? average ?? undefined) },
    bars('umur', 'cyan', t.ageRanges, text.kids.ages, t.columns.kids, [
      ...AGE_RANGES.map(({ id }, i) => mark(text.age.range(id), count((kid) => ageRangeOf(kid.birthDate, today) === id), { tone: TONES[i]!, to: `/anak?umur=${encodeURIComponent(id)}` })),
      ...(unknown > 0 ? [mark(text.age.unknown, unknown, { tone: 'quiet', to: '/anak?umur=kosong' })] : []),
    ], { whole: true, about }),
    ...(has.cards
      ? [
          bars('kelengkapan', 'pink', t.completeness, t.completeness, t.columns.kids, (['lengkap', 'cukup', 'kurang'] as const).map((id) =>
            mark(completenessText[id], count((kid) => kid.completeness === id), { tone: DATA_TONES[id], to: `/anak?data=${id}` }),
          ), { whole: true, about }),
        ]
      : []),
    ...(has.groups
      ? [
          bars('grup', 'purple', t.groups, text.kids.group, t.columns.kids, [
            ...GROUPS.map((name) => mark(name, count((kid) => kid.groupName === name), { tone: groupTone(name), to: `/anak?grup=${name}` })),
            ...(ungrouped > 0 ? [mark(text.kids.noGroup, ungrouped, { tone: 'quiet', to: `/anak?grup=${NO_GROUP}` })] : []),
          ], { whole: true, about }),
        ]
      : []),
  ]
}
export function kidsStats(kids: KidSummary[], today: string, has: HasData): Stat[] {
  const share = (label: string, n: number) => stat(label, n, `${number.format(n)} (${Math.round((n / Math.max(1, kids.length)) * 100)}%)`)
  return [
    ...ageStat(kids, today),
    // AN-14 hanya untuk MDL. Di Arcadia yang ditagih hanya tanggal lahirnya.
    has.cards ? share(t.stats.incomplete, kids.filter((kid) => kid.completeness === 'kurang').length) : share(t.stats.ageless, ageless(kids, today)),
  ]
}
/** Anak, selama belum ada kegiatan yang bisa dihitung. */
export const kidsPart = (kids: KidSummary[], today: string, has: HasData, note = t.through(formatMediumDate(today))): Part => ({
  title: t.subjects.anak,
  note,
  stats: [stat(t.kidsLead, kids.length), ...kidsStats(kids, today, has)],
  sections: kidsSections(kids, today, has),
})
const DATA_TONES: Record<Completeness, Tone> = { lengkap: 'green', cukup: 'amber', kurang: 'pink' }

export const reportsIn = (rows: ServiceReportRow[], { from, to, names }: ReportFilter) =>
  rows.filter((row) => (!from || row.date >= from) && (!to || row.date <= to) && (names.length === 0 || names.includes(row.name)))

const STATUSES = ['belum', 'menunggu', 'penyesuaian', 'ditandatangani'] as const
const STATUS_TONES: Record<(typeof STATUSES)[number], Tone> = { belum: 'quiet', menunggu: 'amber', penyesuaian: 'pink', ditandatangani: 'green' }

/** LI-18: persembahan hanya ada kalau yang membuka superadmin. */
export function serviceReportsPart(rows: ServiceReportRow[], superadmin: boolean): Part {
  const s = t.service
  const signed = rows.flatMap((row) => (row.numbers ? [{ ...row, ...row.numbers }] : []))
  type Signed = (typeof signed)[number]
  const mean = (items: Signed[], of: (item: Signed) => number) => (items.length > 0 ? oneDecimal(items.reduce((sum, item) => sum + of(item), 0) / items.length) : 0)
  const sum = (items: Signed[]) => items.reduce((all, item) => all + (item.offering ?? 0), 0)
  const groups = (of: (item: Signed) => string) => [...new Set(signed.map(of))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true })).map((key) => ({ key, items: signed.filter((item) => of(item) === key) }))
  const byName = groups((item) => item.name)
  const byMonth = groups((item) => item.date.slice(0, 7))
  const halls = signed.filter((item) => item.hall !== null)
  const money = (id: string, tint: Tint, title: string, column: string, items: typeof byName, label: (key: string) => string, tone: (key: string) => Tone): Section =>
    bars(id, tint, title, column, s.offering, items.map(({ key, items: own }) => mark(label(key), sum(own), { tone: tone(key), shown: rupiah(sum(own)), note: s.reports(own.length) })))
  const own = (name: string) => serviceLook(name).tint
  return {
    title: text.serviceReport.title,
    note: rows.length === 0 ? s.none : s.note(signed.length),
    stats:
      signed.length === 0
        ? []
        : [
            stat(s.kids, mean(signed, (item) => item.kids)),
            stat(s.companions, mean(signed, (item) => item.companions)),
            stat(s.helpers, mean(signed, (item) => item.helpers)),
            stat(s.hall, mean(halls, (item) => item.hall!)),
            ...(superadmin ? [{ label: s.offering, value: sum(signed), shown: rupiah(sum(signed)) }] : []),
          ],
    sections: [
      ...(rows.length === 0
        ? []
        : [
            bars('status', 'cyan', s.status, s.columns.status, s.columns.reports, STATUSES.map((id) =>
              mark(text.serviceReport.status[id], rows.filter((row) => (row.status === 'draf' ? 'belum' : row.status) === id).length, { tone: STATUS_TONES[id], to: `/kegiatan?laporan=${id}` }),
            ), { whole: true }),
          ]),
      ...(signed.length === 0
        ? []
        : [
            {
              id: 'anak-manual',
              tint: 'amber' as const,
              byService: true,
              title: s.byName,
              kind: 'bars' as const,
              marks: byName.map(({ key, items }) => mark(key, mean(items, (item) => item.kids), { tone: own(key), note: s.inApp(number.format(mean(items, (item) => item.present)), items.length) })),
              columns: [s.columns.service, s.columns.reports, s.columns.kids, s.columns.app],
              rows: byName.map(({ key, items }) => [key, items.length, mean(items, (item) => item.kids), mean(items, (item) => item.present)]),
            },
            bars('pendamping', 'green', s.companionsByName, s.columns.service, s.columns.average, byName.map(({ key, items }) => mark(key, mean(items, (item) => item.companions), { tone: own(key) })), { byService: true }),
            ...(superadmin ? [{ ...money('persembahan', 'purple', s.offeringByName, s.columns.service, byName, (key) => key, own), byService: true }] : []),
            // Satu bulan saja sama dengan totalnya.
            ...(superadmin && byMonth.length > 1 ? [money('persembahan-bulan', 'pink', s.offeringByMonth, t.columns.month, byMonth, (key) => monthName(key, true), () => 'pink')] : []),
          ]),
      ...(rows.length === 0
        ? []
        : [
            {
              id: 'rincian',
              tint: 'blue' as const,
              title: s.details,
              kind: 'table' as const,
              marks: [],
              columns: [
                s.columns.date, s.columns.service, s.columns.status, s.columns.kids, s.columns.app, s.columns.gap, s.columns.hall, s.columns.companions, s.columns.helpers,
                ...(superadmin ? [s.columns.offering] : []), s.columns.signer,
              ],
              rows: rows.map(({ date, name, status, present, numbers }): Cell[] => [
                shortWithYear(date), name, text.serviceReport.status[status], numbers?.kids ?? null, present, numbers ? numbers.kids - present : null, numbers?.hall ?? null, numbers?.companions ?? null,
                numbers?.helpers ?? null, ...(superadmin ? [numbers?.offering ?? null] : []), numbers?.signer ?? null,
              ]),
            },
          ]),
      ...(signed.some((item) => item.changes.length > 0)
        ? [
            {
              id: 'pergantian',
              tint: 'pink' as const,
              title: s.changes,
              kind: 'table' as const,
              marks: [],
              columns: [s.columns.date, s.columns.service, s.columns.task, s.columns.planned, s.columns.served],
              rows: signed.flatMap((item) => item.changes.map((change): Cell[] => [shortWithYear(item.date), item.name, change.task, change.planned.join(', '), change.served.join(', ')])),
            },
          ]
        : []),
    ],
  }
}

/** Hanya untuk Excel, karena berisi nama anak. */
/** AN-9: anak yang datanya sudah dihapus ada di akhir, supaya jumlah hadirnya tetap sama dengan rekapnya. */
export function kidsTable(kids: KidSummary[], days: KidDays[], { times, former }: Pick<ReportFile, 'times' | 'former'>, today: string, hasGroups: boolean): { columns: string[]; rows: Cell[][] } {
  const byId = new Map(days.map((item) => [item.id, item]))
  const attended = new Map(times)
  return {
    columns: ['ID', t.columns.name, t.columns.age, ...(hasGroups ? [text.kids.group] : []), t.columns.times, t.columns.presentDays, t.columns.days, t.columns.percent],
    rows: [...kids.map((kid) => {
      const { present, possible } = byId.get(kid.id) ?? { present: 0, possible: 0 }
      return [
        kid.id,
        kid.name,
        ageOn(kid.birthDate, today)?.years ?? null,
        ...(hasGroups ? [kid.groupName] : []),
        attended.get(kid.id) ?? 0,
        present,
        possible,
        attendancePercent(present, possible),
      ]
    }), ...former.map((kid) => [kid.id, t.formerName(kid.name), ageOn(kid.birthDate, today)?.years ?? null, ...(hasGroups ? [null] : []), attended.get(kid.id) ?? 0, null, null, null])],
  }
}

export interface ReportFile {
  title: string
  range: string
  /** Bagian nama berkasnya, setelah judul. */
  name: string
  through: string | null
  made: string
  parts: Part[]
  /** LP-9: ID anak dan kali hadirnya, hanya untuk Excel. */
  times: [string, number][]
  former: FormerKid[]
}
