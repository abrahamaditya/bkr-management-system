// Rekap kehadiran dalam empat sudut pandang: anaknya, semua ibadah, satu ibadah, dan ibadah khusus (LP-8 sampai LP-11).
import { serviceLook } from '../components/serviceLook'
import type { BranchId } from '../config/branch'
import type { AttendanceReport, FormerKid, KidSummary } from '../data/api'
import { byName } from '../domain/kid'
import { placesOf } from '../domain/rank'
import { SERVICE_PRESETS } from '../domain/service'
import { dotted, formatMediumDate, formatShortDate } from '../domain/time'
import { text } from '../text/id'
import { agesSection, ageStat, bars, kidsSections, kidsStats, mark, monthName, number, oneDecimal, rangesSection, stat, type Part, type Section } from './content'
import { topHelpers } from './helpers'

const t = text.report
export type AttendanceView = 'anak' | 'semua' | 'ibadah' | 'khusus'
export interface KidTimes extends KidSummary {
  /** LP-9: kali hadir di ibadah dan rentang yang dipilih. */
  times: number
  /** AN-9: data anaknya sudah dihapus. */
  former?: boolean
}
type Service = AttendanceReport['byName'][number]
const TOP = 10

/** LP-8: ibadah khusus adalah kegiatan yang namanya di luar pilihan tetap cabangnya (KG-2). Urutannya mengikuti jamnya. */
export function splitServices(names: string[], branch: BranchId): { regular: string[]; special: string[] } {
  const known = SERVICE_PRESETS[branch].map((preset) => preset.name)
  return { regular: known.filter((name) => names.includes(name)), special: names.filter((name) => !known.includes(name)) }
}

const withoutData = (kid: FormerKid): Omit<KidTimes, 'times'> => ({
  ...kid, former: true, groupName: null, oneTime: false, cardPrinted: false, cardDelivered: false, completeness: 'lengkap', missing: [],
  registered: '', last: null, attended: 0, present: 0, possible: 0, points: 0, gemar: null,
})

/** LP-9: yang 0 kali hanya anak yang sudah terdaftar sampai tanggal terakhir yang dihitung. */
export function kidTimes(report: AttendanceReport, kids: KidSummary[]): KidTimes[] {
  const times = new Map(report.times)
  return [...kids, ...report.former.map(withoutData)]
    .filter((kid) => times.has(kid.id) || (report.through !== null && kid.registered <= report.through))
    .map((kid) => ({ ...kid, times: times.get(kid.id) ?? 0 }))
    .sort((a, b) => b.times - a.times || byName(a, b))
}

/** LP-16: rata-rata per ibadah tanpa yang kehadirannya tidak lengkap. null kalau tidak ada yang lengkap. */
function averageOf(services: Service[]): number | null {
  const times = services.reduce((sum, item) => sum + item.held - item.incomplete.length, 0)
  const kids = services.reduce((sum, item) => sum + item.dates.reduce((n, [, count]) => n + count, 0), 0)
  return times > 0 ? oneDecimal(kids / times) : null
}
const averageStat = (label: string, value: number | null) => (value === null ? stat(label, 0, '-') : stat(label, value))
const heldText = (services: Service[]) => t.timesHeld(services.reduce((sum, item) => sum + item.held, 0), services.reduce((sum, item) => sum + item.incomplete.length, 0))
/** Semua tanggalnya, termasuk yang kehadirannya tidak lengkap atau digabung. */
const everyDate = (item: Service) =>
  [
    ...item.dates,
    ...item.incomplete.filter(([date]) => !item.dates.some(([day]) => day === date)),
    ...(item.merged ?? [])
      .filter(([date]) => !item.dates.some(([day]) => day === date) && !item.incomplete.some(([day]) => day === date))
      .map(([date, time]): [string, number, string] => [date, 0, time]),
  ].sort(([a], [b]) => a.localeCompare(b))
/** Jamnya hanya ditulis kalau di tanggal itu ada ibadah lain yang namanya sama. */
const incompleteDays = (item: Service) =>
  item.incomplete.map(([date, , time]) => (item.dates.some(([day]) => day === date) ? t.incomplete.at(formatShortDate(date), dotted(time)) : formatShortDate(date)))
const incompleteOf = (services: Service[]) => services.flatMap((item) => incompleteDays(item).map((day) => `${item.name} ${day}`))
const mergedDays = (item: Service) =>
  (item.merged ?? []).map(([date, time, into]) =>
    t.merged.item(item.dates.some(([day]) => day === date) ? t.incomplete.at(formatShortDate(date), dotted(time)) : formatShortDate(date), into),
  )
const mergedOf = (services: Service[]) =>
  services.flatMap((item) =>
    (item.merged ?? []).map(([date, time, into]) =>
      t.merged.item(`${item.name} ${item.dates.some(([day]) => day === date) ? t.incomplete.at(formatShortDate(date), dotted(time)) : formatShortDate(date)}`, into),
    ),
  )
/** LP-16 & LP-18: yang tidak lengkap atau digabung disebut satu per satu di keterangan halamannya. */
const noted = (note: string, items: string[], sentence: (items: string[]) => string) => (items.length > 0 ? `${note.replace(/\.$/, '')}. ${sentence(items)}` : note)

/** LP-17: ibadah yang baru dihitung sejak satu tanggal. */
export const countedNote = ({ countedFrom }: AttendanceReport) => countedFrom.map(([name, date]) => t.counted(name, formatMediumDate(date))).join(' ')
/** LP-18: keterangan saat filter memilih ibadah yang semuanya digabung. */
export const mergedNote = ({ byName }: AttendanceReport) => {
  const items = mergedOf(byName)
  return items.length > 0 ? t.merged.known(items) : ''
}

const remarked = (note: string, remark: string) => (remark ? `${note.replace(/\.$/, '')}. ${remark}` : note)

const total = (services: Service[]) => services.reduce((sum, item) => sum + item.attendance, 0)
const each = (sum: number, count: number) => (count > 0 ? oneDecimal(sum / count) : 0)
const tone = (name: string) => serviceLook(name).tint
const first = (service: Service) => everyDate(service)[0]?.[0] ?? ''

/** Ibadah rutin menurut jamnya, lalu ibadah khusus menurut tanggalnya. */
function inOrder(services: Service[], branch: BranchId): { regular: Service[]; special: Service[] } {
  const { regular, special } = splitServices(services.map((item) => item.name), branch)
  const find = (name: string) => services.find((item) => item.name === name)!
  return { regular: regular.map(find), special: special.map(find).sort((a, b) => first(a).localeCompare(first(b)) || a.name.localeCompare(b.name, 'id', { numeric: true })) }
}

const attended = (kids: KidTimes[]) => kids.filter((kid) => kid.times > 0)

const kidRanges = (id: string, kids: KidTimes[], withZero: boolean) =>
  rangesSection(id, kids.map((kid) => kid.times), withZero, { title: t.ranges, column: t.columns.times, unit: t.columns.kids })

function topSection(id: string, kids: KidTimes[]): Section {
  const present = attended(kids)
  const places = placesOf(present.map((kid) => kid.times))
  return {
    id,
    tint: 'pink',
    title: t.top,
    kind: 'people',
    kids: true,
    marks: present.slice(0, TOP).map((kid, i) => mark(kid.name, kid.times, {
      id: kid.id, rank: places[i], shown: text.profile.times(kid.times), ...(kid.former ? { note: text.attend.former } : { to: `/anak/${kid.id}` }),
    })),
    columns: ['ID', t.columns.name, t.columns.times],
    rows: present.map((kid) => [kid.id, kid.former ? t.formerName(kid.name) : kid.name, kid.times]),
  }
}

const methodsSection = (id: string, { scans, attendance }: AttendanceReport): Section =>
  bars(id, 'cyan', t.methods, t.columns.method, t.columns.attendance, [
    mark(text.profile.methods['Scan QR'], scans, { tone: 'blue' }),
    mark(text.profile.methods.Manual, attendance - scans, { tone: 'amber' }),
  ], { whole: true })

/** Setiap ibadah dengan garisnya sendiri. Di Excel isinya satu baris untuk setiap tanggal. */
function trendsSection(services: Service[]): Section {
  const dates = [...new Set(services.flatMap((item) => item.dates.map(([date]) => date)))].sort()
  const counts = services.map((item) => new Map(item.dates.map(([date, kids]) => [date, kids])))
  const values = services.map((item) => item.dates.map(([, kids]) => kids))
  return {
    id: 'tren',
    tint: 'green',
    title: t.trends,
    kind: 'trends',
    marks: services.map((item) => mark(item.name, item.average!)),
    series: services.map((item, i) => ({
      name: item.name,
      tone: tone(item.name),
      average: t.average(number.format(item.average!)),
      note: t.span(Math.max(...values[i]!), Math.min(...values[i]!)),
      dates: item.dates.map(([date]) => date),
      values: values[i]!,
    })),
    columns: [t.columns.service, t.columns.average, t.columns.highest, t.columns.lowest],
    rows: services.map((item, i) => [item.name, item.average, Math.max(...values[i]!), Math.min(...values[i]!)]),
    sheet: { columns: [t.columns.date, ...services.map((item) => item.name)], rows: dates.map((date) => [date, ...counts.map((of) => of.get(date) ?? null)]) },
  }
}

/** Di Excel yang tidak lengkap punya kolomnya sendiri, supaya rata-ratanya tidak dikira salah hitung. */
const table = (services: Service[]): Pick<Section, 'columns' | 'rows' | 'sheet'> => {
  const columns = [t.columns.service, t.columns.held, t.columns.attendance, t.columns.average]
  const rows = services.map((item) => [item.name, item.held, item.attendance, item.average])
  const marked = services.some((item) => item.incomplete.length > 0)
  return { columns, rows, ...(marked && { sheet: { columns: [...columns, t.columns.incomplete], rows: rows.map((row, i) => [...row, services[i]!.incomplete.length]) } }) }
}

const specialSection = (services: Service[]): Section => ({
  ...bars('khusus-kegiatan', 'amber', t.specialTotals, t.columns.service, t.columns.attendance, services.map((item) =>
    mark(item.name, item.attendance, { tone: tone(item.name), note: [item.held === 1 ? formatMediumDate(first(item)) : heldText([item]), item.held === 1 ? item.incomplete.length > 0 && t.incomplete.mark.toLowerCase() : item.average !== null && t.average(number.format(item.average)).toLowerCase()].filter(Boolean).join(', ') }),
  ), { byService: true }),
  columns: [t.columns.service, t.columns.date, t.columns.attendance],
  rows: services.map((item) => [item.name, item.held === 1 ? formatShortDate(first(item)) : text.profile.times(item.held), item.attendance]),
  sheet: {
    columns: [t.columns.service, t.columns.date, t.columns.held, t.columns.attendance, t.columns.average, ...(incompleteOf(services).length > 0 ? [t.columns.incomplete] : [])],
    rows: services.map((item) => [item.name, everyDate(item).map(([date]) => date).join(', '), item.held, item.attendance, item.average, ...(incompleteOf(services).length > 0 ? [item.incomplete.length] : [])]),
  },
})

const held = (report: AttendanceReport) => t.held(report.services, report.weeks.length, formatMediumDate(report.through!))

/** Anak: kehadiran semua anak di semua ibadah, lalu datanya. */
function everyKid(report: AttendanceReport, kids: KidTimes[], all: KidSummary[], today: string, has: Has, attention: Section[], narrowed: boolean, chosen: boolean): Part {
  const weeks = report.weeks.filter((week) => !week.missing)
  const weekly = weeks.map((week) =>
    mark(week.first === week.last ? formatShortDate(week.first) : t.week(formatShortDate(week.first), formatShortDate(week.last)), week.kids),
  )
  // Tanpa pilihan ibadah, kehadiran sebelum tanggal mulainya tetap ikut di sini.
  const remark = chosen ? countedNote(report) : ''
  const months = report.registered.map((item) => mark(monthName(item.month, false), item.kids))
  return {
    title: t.subjects.anak,
    note: remarked(noted(noted(held(report), incompleteOf(report.byName), t.incomplete.known), mergedOf(report.byName), t.merged.known), remark),
    remark,
    stats: [
      averageStat(t.stats.average, weeks.length > 0 ? report.average : null),
      stat(t.kidsLead, all.length),
      stat(t.stats.kids, report.kids),
      stat(t.stats.averageTimes, each(report.attendance, report.kids)),
      stat(t.stats.newKids, report.newKids),
    ],
    more: kidsStats(all, today, has),
    sections: [
      ...(weeks.length > 0
        ? [
            {
              id: 'minggu',
              tint: 'blue' as const,
              title: t.weeks,
              kind: 'weeks' as const,
              trend: true,
              marks: weekly,
              dates: weeks.map((week) => week.last),
              columns: [t.columns.dates, t.columns.present],
              rows: weeks.map((week, i) => [weekly[i]!.label, week.kids]),
            },
          ]
        : []),
      // Di laptop dua bagian bersebelahan, jadi yang tingginya mirip dipasangkan.
      ...attention,
      ...(has.scan ? [methodsSection('cara', report)] : []),
      kidRanges('rentang', kids, true),
      topSection('rajin', kids),
      ...kidsSections(all, today, has, narrowed),
      // Untuk satu bulan, jumlah anak barunya sudah ada di angka ringkasan.
      ...(months.length > 1
        ? [
            {
              id: 'anak-baru',
              tint: 'green' as const,
              title: t.registered,
              kind: 'months' as const,
              marks: months,
              dates: report.registered.map((item) => `${item.month}-01`),
              columns: [t.columns.month, t.columns.kids],
              rows: report.registered.map((item) => [monthName(item.month, true), item.kids]),
            },
          ]
        : []),
    ],
  }
}

/** chosen: nama kegiatannya dipilih di Filter, jadi setiap ibadah khusus ditulis sendiri. */
function everyService(report: AttendanceReport, branch: BranchId, chosen: boolean): Part {
  const { regular, special } = inOrder(report.byName.filter((item) => item.held > 0), branch)
  const folded = !chosen && special.length > 1
  const listed = folded ? regular : [...regular, ...special]
  const bundle = { attendance: total(special), average: averageOf(special) }
  const services = (id: string, title: string, tint: Section['tint'], of: 'average' | 'attendance'): Section => ({
    id,
    tint,
    byService: true,
    title,
    kind: 'bars',
    marks: [
      ...listed.flatMap((item) => (item[of] === null ? [] : [mark(item.name, item[of], { tone: tone(item.name), note: heldText([item]) })])),
      ...(folded && bundle[of] !== null ? [mark(t.special, bundle[of], { tone: 'quiet', note: heldText(special) })] : []),
    ],
    ...table([...regular, ...special]),
  })
  const repeated = listed.filter((item) => item.dates.length > 1)
  const remark = [countedNote(report), report.countedFrom.length > 0 && !chosen && t.countedRest].filter(Boolean).join(' ')
  return {
    title: t.views.semua,
    note: remarked(noted(noted(held(report), incompleteOf(report.byName), t.incomplete.left), mergedOf(report.byName), t.merged.left), remark),
    remark,
    stats: [
      averageStat(t.stats.averageService, report.serviceAverage),
      stat(t.stats.services, report.services),
      stat(t.stats.attendance, report.attendance),
    ],
    more: [stat(t.stats.weeks, report.weeks.length)],
    sections: [
      services('kegiatan', t.byName, 'amber', 'average'),
      services('total', t.totals, 'cyan', 'attendance'),
      ...(repeated.length > 0 ? [trendsSection(repeated)] : []),
    ],
  }
}

type Dates = Service['dates']
/** Jam yang dipakai kurang dari empat kali dianggap jadwal khusus di tanggal itu. */
const SETTLED = 4
const MOVED_MINUTES = 30
const NEW_AFTER_DAYS = 28
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** LP-15: jam tetap sebuah ibadah dari waktu ke waktu. Lebih dari satu kalau jamnya pernah pindah. */
export function hoursOf(dates: Dates): { time: string; from: string }[] {
  const runs: { time: string; from: string; times: number }[] = []
  for (const [date, , time] of dates) {
    const last = runs.at(-1)
    if (last?.time === time) last.times++
    else runs.push({ time, from: date, times: 1 })
  }
  // Selingan yang diapit jam yang sama tidak memutus hitungannya.
  for (let i = 1; i < runs.length - 1; ) {
    const [before, now, after] = [runs[i - 1]!, runs[i]!, runs[i + 1]!]
    if (now.times < SETTLED && before.time === after.time && before.times + after.times > now.times) {
      before.times += after.times
      runs.splice(i, 2)
      i = Math.max(1, i - 1)
    } else i++
  }
  const settled = runs.filter((run) => run.times >= SETTLED)
  const used = settled.length > 0 ? settled : [...runs].sort((a, b) => b.times - a.times).slice(0, 1)
  return used.filter((run, i) => run.time !== used[i - 1]?.time).map(({ time, from }) => ({ time, from }))
}

/** began: tanggal pertama yang tercatat dari semua ibadah. */
function hoursNote(dates: Dates, began: string) {
  const [now, before] = hoursOf(dates).reverse()
  const time = dotted(now!.time)
  if (before) return t.hours.moved(time, formatMediumDate(now!.from), dotted(before.time))
  const first = dates[0]![0]
  const isNew = dates.length >= SETTLED && Date.parse(first) - Date.parse(began) > NEW_AFTER_DAYS * 86_400_000
  return isNew ? t.hours.began(time, formatMediumDate(first)) : t.hours.only(time)
}
/** Jamnya ikut ditulis kalau di tanggal itu jauh dari jam tetapnya. */
function dayLabel([date, , time]: Dates[number], hours: ReturnType<typeof hoursOf>) {
  const usual = hours.filter((item) => item.from <= date).at(-1) ?? hours[0]!
  const moved = Math.abs(minutesOf(time) - minutesOf(usual.time)) >= MOVED_MINUTES
  return moved ? t.hours.other(formatShortDate(date), dotted(time)) : formatShortDate(date)
}

/** Setiap tanggal dengan jamnya. Yang kehadirannya tidak lengkap atau digabung tetap ada, dengan keterangannya. */
function dateSheet({ dates, incomplete, merged = [] }: Service): NonNullable<Section['sheet']> {
  const hasNotes = incomplete.length > 0 || merged.length > 0
  const row = (mark: string | null) => ([date, count, time]: Dates[number]): (string | number | null)[] => [date, dotted(time), count, ...(hasNotes ? [mark] : [])]
  const mergedRows = merged.map(([date, time, into]): (string | number | null)[] => [date, dotted(time), null, t.merged.to(into)])
  return {
    columns: [t.columns.date, t.columns.hour, t.columns.present, ...(hasNotes ? [t.columns.note] : [])],
    rows: [...dates.map(row(null)), ...incomplete.map(row(t.incomplete.mark)), ...mergedRows].sort((a, b) => `${a[0]} ${a[1]}`.localeCompare(`${b[0]} ${b[1]}`)),
  }
}

export interface Has {
  branch: BranchId
  scan: boolean
  /** Jadwal pelayanan dan laporan ibadah. */
  helpers: boolean
  groups: boolean
  cards: boolean
}

/** attention: isi FU-1, hanya untuk Anak. narrowed: ada filter yang dipakai. base: rekap tanpa filter, untuk mengetahui jam tetap ibadahnya. */
export function attendancePart(report: AttendanceReport, all: KidSummary[], today: string, view: AttendanceView, has: Has, { chosen = false, attention = [], narrowed = false, base }: { chosen?: boolean; attention?: Section[]; narrowed?: boolean; base?: AttendanceReport } = {}): Part {
  if (view === 'semua') return everyService(report, has.branch, chosen)
  const kids = kidTimes(report, all)
  if (view === 'anak') return everyKid(report, kids, all, today, has, attention, narrowed, chosen)
  const present = attended(kids)
  const through = formatMediumDate(report.through!)
  const id = (name: string) => `${view}-${name}`
  const about: Section[] = [
    agesSection(id('umur'), t.agesPresent, present, today),
    topSection(id('rajin'), kids),
    ...(has.helpers ? [topHelpers(id('kakak'), report.helpers)] : []),
    kidRanges(id('rentang'), kids, false),
    ...(has.scan ? [methodsSection(id('cara'), report)] : []),
  ]
  const shared = [stat(t.stats.attendance, report.attendance), stat(t.stats.kids, report.kids), ...ageStat(present, today)]
  if (view === 'khusus') {
    const heldList = report.byName.filter((item) => item.held > 0)
    const { regular, special } = inOrder(heldList, has.branch)
    return {
      title: t.views.khusus,
      note: noted(noted(t.through(through), incompleteOf(report.byName), t.incomplete.left), mergedOf(report.byName), t.merged.left),
      stats: [averageStat(t.stats.averageService, averageOf(heldList)), stat(t.stats.special, report.services), ...shared],
      sections: [specialSection([...regular, ...special]), ...about],
    }
  }
  const [service] = report.byName
  const dates = service!.dates
  const every = everyDate(base?.byName.find((item) => item.name === service!.name) ?? service!)
  const hours = hoursOf(every)
  const marks = dates.map((day) => mark(dayLabel(day, hours), day[1]))
  return {
    title: service!.name,
    remark: countedNote(report),
    note: noted(noted(t.heldOne(service!.held, through), incompleteDays(service!), t.incomplete.left), mergedDays(service!), t.merged.left),
    stats: [averageStat(t.stats.averageOne, service!.average), ...shared, stat(t.stats.averageTimes, each(report.attendance, report.kids))],
    more: [stat(t.stats.held, service!.held)],
    sections: [
      ...(dates.length > 0
        ? [
            {
              id: id('tanggal'),
              tint: 'blue' as const,
              title: t.byDate,
              about: hoursNote(every, base?.weeks[0]?.first ?? every[0]![0]),
              kind: 'weeks' as const,
              trend: true,
              marks,
              dates: dates.map(([date]) => date),
              columns: [t.columns.date, t.columns.present],
              rows: dates.map(([, count], i) => [marks[i]!.label, count]),
              sheet: dateSheet(service!),
            },
          ]
        : []),
      ...about,
    ],
  }
}

/** Untuk unduhan lengkap: ibadah khusus ditulis satu per satu. */
export function specialPart(report: AttendanceReport, branch: BranchId): Part | null {
  const { special } = inOrder(report.byName.filter((item) => item.held > 0), branch)
  const held = special.reduce((sum, item) => sum + item.held, 0)
  return special.length < 2
    ? null
    : { title: t.views.khusus, stats: [stat(t.stats.special, held), averageStat(t.stats.averageService, averageOf(special))], sections: [specialSection(special)] }
}
