// Rekap kakak pembina: seberapa sering melayani dan di tugas apa (LP-11 dan LP-14). Hanya di MDL.
import type { AttendanceReport, HelperRecord, ServedHelper } from '../data/api'
import { byText } from '../domain/filter'
import { placesOf } from '../domain/rank'
import { formatMediumDate } from '../domain/time'
import { text } from '../text/id'
import { bars, mark, oneDecimal, rangesSection, stat, type Part, type Section } from './content'

const t = text.report
const TOP = 10

export const topHelpers = (id: string, helpers: ServedHelper[]): Section => ({
  id,
  tint: 'amber',
  title: t.helpers,
  kind: 'people',
  empty: t.noHelpers,
  marks: helpers.slice(0, TOP).map((helper, i, top) => mark(helper.name, helper.times, { id: helper.id, rank: placesOf(top.map((item) => item.times))[i], shown: text.profile.times(helper.times), note: helper.tasks.slice(0, 3).join(', '), to: `/pembina/${helper.id}` })),
  columns: [t.columns.name, t.columns.served, t.columns.tasks],
  rows: helpers.map((helper) => [helper.name, helper.times, helper.tasks.join(', ')]),
})

/** LP-14: yang 0 kali hanya pembina yang masih aktif. */
export function helperTimes(served: ServedHelper[], helpers: HelperRecord[]): ServedHelper[] {
  const known = new Set(served.map((helper) => helper.id))
  const idle = helpers.filter((helper) => helper.active && !known.has(helper.id)).map(({ id, name }) => ({ id, name, times: 0, tasks: [] }))
  return [...served, ...idle.sort(byText((helper) => helper.name))]
}

/** Null kalau belum ada yang tercatat melayani. */
export function helpersPart(report: AttendanceReport, helpers: HelperRecord[]): Part | null {
  const served = report.helpers
  if (served.length === 0) return null
  const all = helperTimes(served, helpers)
  const tasks = new Map<string, number>()
  for (const task of served.flatMap((helper) => helper.tasks)) tasks.set(task, (tasks.get(task) ?? 0) + 1)
  return {
    title: t.subjects.pembina,
    note: t.servedThrough(formatMediumDate(report.through!)),
    stats: [
      stat(t.stats.served, served.length),
      stat(t.stats.averageServed, oneDecimal(served.reduce((sum, helper) => sum + helper.times, 0) / served.length)),
      stat(t.stats.idle, all.length - served.length),
    ],
    sections: [
      topHelpers('pembina-sering', served),
      bars('pembina-tugas', 'green', t.helpersByTask, t.columns.tasks, t.columns.helpers, [...tasks].sort(([a, m], [b, n]) => n - m || a.localeCompare(b, 'id')).map(([task, n]) => mark(task, n))),
      rangesSection('pembina-rentang', all.map((helper) => helper.times), true, { title: t.servedRanges, column: t.columns.served, unit: t.columns.helpers }),
    ],
  }
}
