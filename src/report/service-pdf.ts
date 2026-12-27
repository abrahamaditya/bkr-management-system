// Dua lembar yang menggantikan form kertas (LI-13): Laporan Ibadah Anak dan Laporan Pengajuan Persembahan Kasih.
import { jsPDF } from 'jspdf'
import type { ReportContent, ReportTask, Servant, ServiceReport } from '../data/api'
import { rupiah } from '../domain/payments'
import { assistantsOf, isCounting, namesOf, servants, teachersOf, totalKids, weekOfMonth } from '../domain/service-report'
import { dotted, formatClock, formatLongDate, formatMediumDate, jakartaDate } from '../domain/time'
import { text } from '../text/id'
import { plain } from './pdf'

const PAGE = { width: 297, height: 210 }
const LEFT = 12
const WIDTH = PAGE.width - LEFT * 2
const INK = '#1c1b33'
const MUTED = '#5f5e80'
const copy = text.serviceReport.sheet
const POINT = 25.4 / 72
const SMALLEST = 4.5

type Style = { size?: number; bold?: boolean; ink?: string; align?: 'left' | 'center' | 'right' }

/** Kertas A4 mendatar dengan cara menulis dan menggambar kotak yang dipakai kedua lembar. */
function openSheet(title: string) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true })
  pdf.setProperties({ title: plain(title) })
  pdf.setDrawColor(INK).setLineWidth(0.25)
  const font = ({ size = 9, bold = false, ink = INK }: Style) => pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(ink)
  const write = (value: string, x: number, y: number, style: Style = {}) => void font(style).text(plain(value), x, y, { align: style.align ?? 'left' })
  const wrap = (value: string, width: number, style: Style = {}) => (value === '' ? [] : (font(style).splitTextToSize(plain(value), width - 3) as string[]))
  const lineOf = (size = 9) => size * POINT * 1.18
  /** Tinggi yang dibutuhkan satu kotak untuk isinya. */
  const heightOf = (value: string, width: number, style: Style = {}) => wrap(value, width, style).length * lineOf(style.size) + 2.4
  /** Kotak dengan isinya di tengah. Hurufnya mengecil sampai muat, dan baru dipotong kalau sudah terlalu kecil untuk dibaca. */
  function box(value: string, x: number, y: number, width: number, height: number, wanted: Style = {}) {
    pdf.rect(x, y, width, height)
    const style = { ...wanted, size: wanted.size ?? 9 }
    while (style.size > SMALLEST && wrap(value, width, style).length * lineOf(style.size) > height - 0.8) style.size -= 0.5
    const line = lineOf(style.size)
    const lines = wrap(value, width, style).slice(0, Math.max(1, Math.floor((height - 0.8) / line)))
    const at = style.align === 'center' ? x + width / 2 : style.align === 'right' ? x + width - 1.5 : x + 1.5
    lines.forEach((item, i) => pdf.text(item, at, y + height / 2 + (i - (lines.length - 1) / 2) * line + style.size * POINT * 0.35, { align: style.align ?? 'left' }))
  }
  function sign(strokes: string, x: number, y: number, width: number) {
    const scale = width / 1000
    pdf.setLineWidth(0.5).setLineCap('round').setLineJoin('round')
    for (const line of strokes.split('M').filter(Boolean)) {
      const points = line.split('L').map((point) => point.split(' ').map(Number) as [number, number])
      points.forEach(([px, py], i) => {
        if (i > 0) pdf.line(x + points[i - 1]![0] * scale, y + points[i - 1]![1] * scale, x + px * scale, y + py * scale)
      })
    }
    pdf.setLineWidth(0.25)
  }
  return { pdf, write, wrap, box, sign, heightOf, lineOf }
}

const isSent = (report: ServiceReport) => report.status === 'menunggu' || report.status === 'ditandatangani'
const when = (at: string) => text.serviceReport.at(formatMediumDate(jakartaDate(new Date(at))), formatClock(new Date(at)))
/** LI-12 */
const amountOf = ({ offering, offeringFilled }: ServiceReport) => (offering !== null ? rupiah(offering) : offeringFilled ? copy.hiddenAmount : '')
const withNames = (label: string, people: Servant[]) => `${label}: ${namesOf(people) || '-'}`

export function serviceReportPdf(report: ServiceReport, content: ReportContent, logo: string | null): Blob {
  const { service, signer } = report
  const { pdf, write, wrap, box, sign, heightOf, lineOf } = openSheet(`${copy.service} ${service.name}`)
  write(copy.church, LEFT, 20, { size: 17, bold: true })
  write(copy.service, PAGE.width / 2, 20, { size: 17, bold: true, align: 'center' })
  write(service.name, PAGE.width / 2, 27, { size: 12, align: 'center' })
  if (logo) pdf.addImage(logo, 'PNG', LEFT + WIDTH - 22, 8, 22, 22)
  write(`${text.serviceReport.week(weekOfMonth(service.date))}`, LEFT, 34, { size: 10, bold: true })
  write(formatLongDate(service.date), LEFT + WIDTH, 34, { size: 10, bold: true, align: 'right' })

  const widths = [24, 52, 40, 40, 34, 18, 33, 32]
  const x = widths.map((_, i) => LEFT + widths.slice(0, i).reduce((sum, width) => sum + width, 0))
  let y = 38
  copy.columns.forEach((title, i) => box(title, x[i]!, y, widths[i]!, 10, { size: 8.5, bold: true, align: 'center' }))
  y += 10

  const isMusic = (task: ReportTask) => task.section === 'PW' || /^media/i.test(task.name)
  const music = content.tasks.filter((task) => isMusic(task) && task.served.length > 0).map((task) => withNames(task.name, task.served)).join('\n')
  const rows = content.classes.map((item) => [namesOf(teachersOf(content, item)), namesOf(assistantsOf(content, item)), item.name, String(item.kids ?? ''), item.lesson, item.activity])
  // Hurufnya dikecilkan sampai semua kelas muat di satu lembar.
  const measure = (size: number) => {
    const heights = rows.map((row) => Math.max(9, ...row.map((value, i) => heightOf(value, widths[i + 2]!, { size }))))
    const all = Math.max(heights.reduce((sum, height) => sum + height, 0), heightOf(music, widths[1]!, { size }), 24)
    return { size, heights, all }
  }
  const table = [9, 8, 7, 6, 5].map(measure).find((item) => item.all <= 84) ?? measure(5)
  const spare = (table.all - table.heights.reduce((sum, height) => sum + height, 0)) / Math.max(1, rows.length)
  box(`${dotted(service.time)} WIB`, x[0]!, y, widths[0]!, table.all, { size: 11, bold: true, align: 'center' })
  pdf.rect(x[1]!, y, widths[1]!, table.all)
  wrap(music, widths[1]!, { size: table.size }).forEach((line, i) => pdf.text(line, x[1]! + 1.5, y + 4 + i * lineOf(table.size)))
  let at = y
  rows.forEach((row, r) => {
    const height = table.heights[r]! + spare
    row.forEach((value, i) => box(value, x[i + 2]!, at, widths[i + 2]!, height, { size: i === 3 ? 12 : table.size, bold: i === 3, align: i === 3 ? 'center' : 'left' }))
    at += height
  })
  y += table.all + 4

  const totals: [string, string][] = [
    [copy.totals.kids, String(totalKids(content))],
    [copy.totals.hall, content.hall === null ? '' : String(content.hall)],
    [copy.totals.helpers, String(servants(content).length)],
    [copy.totals.companions, content.companions === null ? '' : String(content.companions)],
  ]
  const money: [string, string][] = [
    [copy.totals.offering, amountOf(report)],
    [text.serviceReport.counters, namesOf(content.tasks.filter(isCounting).flatMap((task) => task.served))],
    [text.serviceReport.receiver, content.receiver],
    [text.serviceReport.remarks, content.remarks],
  ]
  totals.forEach(([label, value], i) => {
    box(label, LEFT, y + i * 8, 48, 8, { bold: true, size: 8.5 })
    box(value, LEFT + 48, y + i * 8, 22, 8, { bold: true, size: 11, align: 'center' })
  })
  money.forEach(([label, value], i) => {
    box(label, LEFT + 74, y + i * 8, 30, 8, { bold: true, size: 8.5 })
    box(value, LEFT + 104, y + i * 8, 84, 8, { bold: i === 0, size: i === 0 ? 11 : 8 })
  })

  const right = LEFT + 194
  const width = LEFT + WIDTH - right
  write(copy.reportedBy, right + width / 2, y + 4, { align: 'center' })
  if (signer?.strokes) sign(signer.strokes, right + width / 2 - 25, y + 6, 50)
  else write(copy.unsigned, right + width / 2, y + 17, { size: 9, ink: MUTED, align: 'center' })
  pdf.line(right + 8, y + 27, right + width - 8, y + 27)
  if (signer) write(signer.name, right + width / 2, y + 31.5, { bold: true, align: 'center' })
  write(`${text.serviceReport.signerPosts[signer?.post ?? 'koordinator']} ${service.name}`, right + width / 2, y + 36, { size: 8.5, align: 'center' })
  if (report.signedAt) write(when(report.signedAt), right + width / 2, y + 40, { size: 7.5, ink: MUTED, align: 'center' })

  // Tugas lain tidak punya kolom di form kertasnya, jadi ditulis di bawah.
  const classNames = new Set(content.classes.map((item) => item.name.toLowerCase()))
  const rest = content.tasks.filter((task) => !isMusic(task) && !isCounting(task) && task.served.length > 0 && !classNames.has(task.name.toLowerCase()) && !/^(asisten|firman$)/i.test(task.name))
  if (rest.length > 0) {
    const line = `${copy.othersServing} ${rest.map((task) => withNames(task.name, task.served)).join('. ')}.`
    wrap(line, 188, { size: 7.5 }).slice(0, 5).forEach((item, i) => pdf.text(item, LEFT, y + 37 + i * lineOf(7.5)))
  }
  return pdf.output('blob')
}

/** Semua ibadah di satu tanggal. Yang laporannya belum dikirim tetap punya kolom, supaya terlihat kurangnya. */
export function offeringPdf(date: string, reports: ServiceReport[]): Blob {
  const { pdf, write, box, sign } = openSheet(`${copy.offering} ${date}`)
  write(copy.church, LEFT, 15, { size: 14, bold: true })
  write(copy.kidsService, LEFT, 21, { size: 10, bold: true })
  write(copy.offering, PAGE.width / 2, 17, { size: 15, bold: true, align: 'center' })
  write(`${copy.day}: ${formatLongDate(date)}`, PAGE.width / 2, 24, { size: 10.5, bold: true, align: 'center' })

  const names = [...new Set(reports.filter(isSent).flatMap((report) => report.content!.classes.map((item) => item.name)))]
  const label = 38
  const column = (WIDTH - label) / Math.max(1, reports.length)
  const count = Math.min(11, column * 0.28)
  const x = (i: number) => LEFT + label + i * column
  const size = reports.length > 6 ? 6.5 : 7.5
  const small: Style = { size }
  let y = 28
  box(copy.about, LEFT, y, label, 9, { size: 8, bold: true, align: 'center' })
  reports.forEach(({ service }, i) => {
    box(`${service.name}\n${dotted(service.time)}`, x(i), y, column - count, 9, { ...small, bold: true, align: 'center' })
    box(copy.kids, x(i) + column - count, y, count, 9, { ...small, bold: true, align: 'center' })
  })
  y += 9

  // Sisa tingginya dibagi rata, jadi semua kelas selalu muat di satu lembar.
  const row = Math.min(6, 102 / Math.max(1, names.length * 2))
  for (const name of names) {
    box(name, LEFT, y, label, row, { size: Math.min(8, row * 1.9) })
    box(copy.assistant, LEFT, y + row, label, row, { size: Math.min(8, row * 1.9), ink: MUTED })
    reports.forEach((report, i) => {
      const item = isSent(report) ? report.content!.classes.find((other) => other.name === name) : undefined
      const fit = { size: Math.min(size, row * 1.5) }
      box(item ? namesOf(teachersOf(report.content!, item)) : '', x(i), y, column - count, row, fit)
      box(item ? namesOf(assistantsOf(report.content!, item)) : '', x(i), y + row, column - count, row, fit)
      box(item ? String(item.kids ?? '') : '', x(i) + column - count, y, count, row * 2, { size: 9, bold: true, align: 'center' })
    })
    y += row * 2
  }
  box(copy.totals.kids, LEFT, y, label, 6, { size: 8, bold: true })
  box(copy.totals.offering, LEFT, y + 6, label, 6, { size: 8, bold: true })
  reports.forEach((report, i) => {
    box(isSent(report) ? String(totalKids(report.content!)) : '', x(i), y, column, 6, { size: 9, bold: true, align: 'right' })
    box(isSent(report) ? amountOf(report) : '', x(i), y + 6, column, 6, { size: 8, bold: true, align: 'right' })
  })
  y += 15

  for (const [title, test] of [[copy.musician, /^pemusik/i], [copy.equipment, /^perlengkapan/i], [copy.soundman, /^soundman/i]] as const) {
    box(title, LEFT, y, label, 6, { size: 8 })
    reports.forEach((report, i) => box(isSent(report) ? namesOf(report.content!.tasks.filter((task) => test.test(task.name)).flatMap((task) => task.served)) : '', x(i), y, column, 6, { size: size - 0.5 }))
    y += 6
  }
  y += 3

  reports.forEach(({ status, signer, service }, i) => {
    const width = column - 2
    box(copy.inCharge, x(i) + 1, y, width, 5, { ...small, align: 'center' })
    pdf.rect(x(i) + 1, y + 5, width, 17)
    if (signer?.strokes) sign(signer.strokes, x(i) + 1 + width / 2 - 14, y + 5.5, 28)
    else write(text.serviceReport.status[status], x(i) + 1 + width / 2, y + 13, { size: size - 0.5, ink: MUTED, align: 'center' })
    if (signer) write(signer.name, x(i) + 1 + width / 2, y + 20.5, { size, bold: true, align: 'center' })
    box(`${text.serviceReport.signerPosts[signer?.post ?? 'koordinator']} ${service.name.replace(/^ibadah /i, '')}`, x(i) + 1, y + 22, width, 7, { size: size - 0.5, align: 'center' })
  })
  return pdf.output('blob')
}
