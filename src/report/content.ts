// Isi laporan disusun sekali di sini, lalu dipakai layar, PDF, dan Excel. Jadi angkanya selalu sama.
import type { AttendanceReport, KidDays, KidSummary, PointsReport, ReportFilter, ServiceReportRow } from '../data/api'
import { AGE_RANGES, ageOn, ageRangeOf } from '../domain/age'
import { CARD_FILTERS, cardStatus, GROUPS, NO_GROUP } from '../domain/kid'
import { COUNTED_CATEGORIES, GEMAR_POINTS, type Gemar } from '../domain/points'
import { rupiah } from '../domain/payments'
import { attendancePercent } from '../domain/report'
import { formatMediumDate, formatShortDate } from '../domain/time'
import { categoryText, text } from '../text/id'

export interface Mark {
  label: string
  value: number
  shown: string
  note?: string
  /** Daftar anak di balik angka ini. */
  to?: string
}
export type Cell = string | number | null
export interface Section {
  title: string
  /** 'table' tidak digambar sebagai grafik. Di layar isinya ditulis sebagai daftar. */
  kind: 'weeks' | 'months' | 'bars' | 'table'
  marks: Mark[]
  /** Tanggal setiap titik di grafik mingguan. */
  dates?: string[]
  columns: string[]
  rows: Cell[][]
}
export interface Stat {
  label: string
  value: number
  shown: string
}
export interface Part {
  title: string
  note?: string
  stats?: Stat[]
  sections: Section[]
}

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
/** 27 Des 2026, supaya muat satu baris di tabel PDF. */
const shortWithYear = (date: string) => `${formatShortDate(date)} ${date.slice(0, 4)}`
const t = text.report
const stat = (label: string, value: number): Stat => ({ label, value, shown: number.format(value) })
const mark = (label: string, value: number, more: Partial<Mark> = {}): Mark => ({ label, value, shown: number.format(value), ...more })
const bars = (title: string, column: string, unit: string, marks: Mark[]): Section => ({
  title,
  kind: 'bars',
  marks,
  columns: [column, unit],
  rows: marks.map((item) => [item.label, item.value]),
})

export const monthName = (month: string, withYear: boolean) =>
  `${text.months[Number(month.slice(5)) - 1]}${withYear ? ` ${month.slice(0, 4)}` : ''}`

export const attendanceStats = (report: AttendanceReport): Stat[] => [
  stat(t.stats.average, report.average),
  stat(t.stats.kids, report.kids),
  stat(t.stats.services, report.services),
  stat(t.stats.newKids, report.newKids),
]

export function attendanceSections(report: AttendanceReport): Section[] {
  const weeks = report.weeks.map((week) =>
    mark(week.first === week.last ? formatShortDate(week.first) : t.week(formatShortDate(week.first), formatShortDate(week.last)), week.kids),
  )
  const months = report.registered.map((item) => mark(monthName(item.month, false), item.kids))
  return [
    {
      title: t.weeks,
      kind: 'weeks',
      marks: weeks,
      dates: report.weeks.map((week) => week.last),
      columns: [t.columns.dates, t.columns.present],
      rows: report.weeks.map((week, i) => [weeks[i]!.label, week.kids]),
    },
    {
      title: t.byName,
      kind: 'bars',
      marks: report.byName.map((item) => mark(item.name, item.average, { note: t.held(item.held, item.attendance) })),
      columns: [t.columns.service, t.columns.held, t.columns.attendance, t.columns.average],
      rows: report.byName.map((item) => [item.name, item.held, item.attendance, item.average]),
    },
    // Untuk satu bulan, jumlah anak barunya sudah ada di angka ringkasan.
    ...(months.length > 1
      ? [
          {
            title: t.registered,
            kind: 'months' as const,
            marks: months,
            columns: [t.columns.month, t.columns.kids],
            rows: report.registered.map((item) => [monthName(item.month, true), item.kids]),
          },
        ]
      : []),
  ]
}

export function pointsPart(points: PointsReport, period: string): Part {
  const group = (name: string | null) => points.groups.find((item) => item.name === name)
  const rated = (value: Gemar | null) => points.gemar.find((item) => item.value === value)?.kids ?? 0
  return {
    title: t.pointsTitle(period),
    note: t.pointsNote(number.format(points.total), points.kids),
    sections: [
      bars(t.categories, t.columns.category, text.profile.points, [
        ...COUNTED_CATEGORIES.map((category) => mark(categoryText[category], points.categories[category])),
        mark(text.profile.gemar, points.categories.gemar),
      ]),
      bars(
        t.groupPoints,
        text.kids.group,
        t.columns.averagePoints,
        [...GROUPS, null].flatMap((name) => {
          const found = group(name)
          return found ? [mark(name ?? text.kids.noGroup, found.average, { note: text.kids.count(found.kids) })] : []
        }),
      ),
      bars(t.gemar, text.profile.gemar, t.columns.kids, [
        ...(Object.keys(GEMAR_POINTS) as Gemar[]).map((value) => mark(value, rated(value))),
        mark(text.profile.gemarNone, rated(null)),
      ]),
    ],
  }
}

export function kidsPart(kids: KidSummary[], today: string, has: { groups: boolean; cards: boolean }): Part {
  const count = (test: (kid: KidSummary) => boolean) => kids.filter(test).length
  const ageless = count((kid) => ageRangeOf(kid.birthDate, today) === null)
  const ungrouped = count((kid) => !kid.groupName)
  return {
    title: t.kidsTitle,
    note: t.kidsNote(kids.length, formatMediumDate(today)),
    sections: [
      bars(t.ages, text.kids.ages, t.columns.kids, [
        ...AGE_RANGES.map(({ id }) => mark(text.age.range(id), count((kid) => ageRangeOf(kid.birthDate, today) === id), { to: `/anak?umur=${encodeURIComponent(id)}` })),
        ...(ageless > 0 ? [mark(text.age.unknown, ageless, { to: '/anak?umur=kosong' })] : []),
      ]),
      ...(has.groups
        ? [
            bars(t.groups, text.kids.group, t.columns.kids, [
              ...GROUPS.map((name) => mark(name, count((kid) => kid.groupName === name), { to: `/anak?grup=${name}` })),
              ...(ungrouped > 0 ? [mark(text.kids.noGroup, ungrouped, { to: `/anak?grup=${NO_GROUP}` })] : []),
            ]),
          ]
        : []),
      ...(has.cards
        ? [
            bars(t.cards, text.kids.card, t.columns.kids, CARD_FILTERS.map((id) =>
              mark(text.kids.cards[id], count((kid) => cardStatus(kid) === id), { to: `/anak?kartu=${id}` }),
            )),
          ]
        : []),
    ],
  }
}

export const reportsIn = (rows: ServiceReportRow[], { from, to, names }: ReportFilter) =>
  rows.filter((row) => (!from || row.date >= from) && (!to || row.date <= to) && (names.length === 0 || names.includes(row.name)))

const STATUSES = ['belum', 'menunggu', 'penyesuaian', 'ditandatangani'] as const

/** LI-18: persembahan hanya ada kalau yang membuka superadmin. */
export function serviceReportsPart(rows: ServiceReportRow[], superadmin: boolean): Part {
  const s = t.service
  const signed = rows.flatMap((row) => (row.numbers ? [{ ...row, ...row.numbers }] : []))
  type Signed = (typeof signed)[number]
  const mean = (items: Signed[], of: (item: Signed) => number) => (items.length > 0 ? Math.round((items.reduce((sum, item) => sum + of(item), 0) / items.length) * 10) / 10 : 0)
  const sum = (items: Signed[]) => items.reduce((all, item) => all + (item.offering ?? 0), 0)
  const groups = (of: (item: Signed) => string) => [...new Set(signed.map(of))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true })).map((key) => ({ key, items: signed.filter((item) => of(item) === key) }))
  const byName = groups((item) => item.name)
  const byMonth = groups((item) => item.date.slice(0, 7))
  const halls = signed.filter((item) => item.hall !== null)
  const money = (title: string, column: string, items: typeof byName, label: (key: string) => string): Section => ({
    ...bars(title, column, s.offering, items.map(({ key, items: own }) => mark(label(key), sum(own), { shown: rupiah(sum(own)), note: s.reports(own.length) }))),
  })
  return {
    title: text.serviceReport.title,
    note: rows.length === 0 ? s.none : s.note(signed.length, rows.length),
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
            bars(s.status, s.columns.status, s.columns.reports, STATUSES.map((id) =>
              mark(text.serviceReport.status[id], rows.filter((row) => (row.status === 'draf' ? 'belum' : row.status) === id).length, { to: `/kegiatan?laporan=${id}` }),
            )),
          ]),
      ...(signed.length === 0
        ? []
        : [
            {
              title: s.byName,
              kind: 'bars' as const,
              marks: byName.map(({ key, items }) => mark(key, mean(items, (item) => item.kids), { note: s.inApp(number.format(mean(items, (item) => item.present)), items.length) })),
              columns: [s.columns.service, s.columns.reports, s.columns.kids, s.columns.app],
              rows: byName.map(({ key, items }) => [key, items.length, mean(items, (item) => item.kids), mean(items, (item) => item.present)]),
            },
            bars(s.companionsByName, s.columns.service, s.columns.average, byName.map(({ key, items }) => mark(key, mean(items, (item) => item.companions)))),
            ...(superadmin ? [money(s.offeringByName, s.columns.service, byName, (key) => key)] : []),
            // Satu bulan saja sama dengan totalnya.
            ...(superadmin && byMonth.length > 1 ? [money(s.offeringByMonth, t.columns.month, byMonth, (key) => monthName(key, true))] : []),
          ]),
      ...(rows.length === 0
        ? []
        : [
            {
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
export function kidsTable(kids: KidSummary[], days: KidDays[], today: string, hasGroups: boolean): { columns: string[]; rows: Cell[][] } {
  const byId = new Map(days.map((item) => [item.id, item]))
  return {
    columns: ['ID', t.columns.name, t.columns.age, ...(hasGroups ? [text.kids.group] : []), t.columns.presentDays, t.columns.days, t.columns.percent],
    rows: kids.map((kid) => {
      const { present, possible } = byId.get(kid.id) ?? { present: 0, possible: 0 }
      return [
        kid.id,
        kid.name,
        ageOn(kid.birthDate, today)?.years ?? null,
        ...(hasGroups ? [kid.groupName] : []),
        present,
        possible,
        attendancePercent(present, possible),
      ]
    }),
  }
}

export interface ReportFile {
  title: string
  range: string
  through: string | null
  made: string
  stats: Stat[]
  parts: Part[]
}
