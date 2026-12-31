import { jsPDF } from 'jspdf'
import { axisTicks } from '../domain/report'
import { text } from '../text/id'
import { rupiah } from '../domain/payments'
import type { Cell, ReportFile, Section, Stat } from './content'
import { trendOf, type Trend } from './trend'

const PAGE = { width: 210, height: 297 }
const LEFT = 16
const WIDTH = PAGE.width - LEFT * 2
const BOTTOM = PAGE.height - 18
const INK = '#26244d'
const MUTED = '#5f5e80'
const LINE = '#e0e3ef'

/** Huruf bawaan PDF hanya mengenal alfabet Latin. */
export const plain = (value: string) => value.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\n\x20-\xff]/g, '?')

export function createPdf(file: ReportFile, color: string): Blob {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  pdf.setProperties({ title: plain(file.title) })
  let y = 22

  const write = (value: string, x: number, at: number, { size = 10, bold = false, ink = INK, align = 'left' as 'left' | 'center' | 'right' } = {}) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(ink)
    pdf.text(plain(value), x, at, { align })
  }
  /** Memotong teks yang lebih lebar dari kolomnya. */
  const fit = (value: string, width: number, size = 10) => {
    pdf.setFont('helvetica', 'normal').setFontSize(size)
    let short = plain(value)
    while (short.length > 1 && pdf.getTextWidth(short) > width) short = `${short.replace(/\.\.\.$/, '').slice(0, -1)}...`
    return short
  }
  const room = (height: number) => {
    if (y + height <= BOTTOM) return
    pdf.addPage()
    y = 22
  }

  function drawBars({ marks }: Section) {
    const highest = Math.max(1, ...marks.map((mark) => mark.value))
    // Kolom nama mengikuti nama terpanjang, karena nama ibadah khusus sering hanya berbeda di ujungnya.
    pdf.setFont('helvetica', 'normal').setFontSize(10)
    const label = Math.min(82, Math.max(53, ...marks.map((mark) => pdf.getTextWidth(plain(mark.label)))))
    const start = LEFT + label + 3
    pdf.setFont('helvetica', 'bold')
    const values = Math.max(...marks.map((mark) => pdf.getTextWidth(plain(mark.shown))))
    // Catatan di kanan, misalnya rincian cash dan transfer, ditulis utuh. Batangnya memendek sampai 40 mm, lalu catatannya turun ke baris kedua.
    pdf.setFont('helvetica', 'normal').setFontSize(9)
    const free = WIDTH - label - 5 - values
    const notes = Math.min(free - 40, Math.max(0, ...marks.map((mark) => (mark.note ? pdf.getTextWidth(plain(mark.note)) + 5 : 0))))
    const longest = Math.min(113 - label, free - notes)
    for (const mark of marks) {
      pdf.setFont('helvetica', 'normal').setFontSize(9)
      const lines = mark.note ? (pdf.splitTextToSize(plain(mark.note), notes) as string[]) : []
      const height = 7 + Math.max(0, lines.length - 1) * 4
      room(height)
      write(fit(mark.label, label), LEFT, y)
      const width = (mark.value / highest) * longest
      pdf.setFillColor(color)
      if (width > 0) pdf.rect(start, y - 3.2, Math.max(0.6, width), 4, 'F')
      write(mark.shown, start + width + 2, y, { bold: true })
      lines.forEach((line, i) => write(line, LEFT + WIDTH, y + i * 4, { size: 9, ink: MUTED, align: 'right' }))
      y += height
    }
  }

  function drawMonths({ marks }: Section) {
    const highest = Math.max(1, ...marks.map((mark) => mark.value))
    const slot = Math.min(20, WIDTH / marks.length)
    const base = y + 32
    marks.forEach((mark, i) => {
      const height = (mark.value / highest) * 26
      pdf.setFillColor(color)
      if (height > 0) pdf.rect(LEFT + i * slot + slot * 0.2, base - height, slot * 0.6, height, 'F')
      write(mark.shown, LEFT + (i + 0.5) * slot, base - height - 1.5, { size: 9, bold: true, align: 'center' })
      write(mark.short ?? mark.label.slice(0, 3), LEFT + (i + 0.5) * slot, base + 5, { size: 9, ink: MUTED, align: 'center' })
    })
    pdf.setDrawColor(LINE).setLineWidth(0.3).line(LEFT, base, LEFT + slot * marks.length, base)
    y = base + 9
  }

  function dashed(from: [number, number], to: [number, number]) {
    pdf.setDrawColor(MUTED).setLineWidth(0.5).setLineDashPattern([1.6, 1.4], 0).line(...from, ...to).setLineDashPattern([], 0)
  }

  /** LP-13: naik atau turun berapa persen, di ujung garis trennya. */
  function trendNote({ label, value }: Trend, x: number, at: number) {
    write(label, x, value ? at - 0.8 : at + 1, { size: 8, ink: MUTED })
    if (value) write(value, x, at + 3.2, { size: 10, bold: true })
  }
  const NOTE = 15

  /** Dua grafik kecil sebaris, satu untuk setiap ibadah. */
  function drawTrends({ series = [] }: Section) {
    const [wide, tall, gap] = [(WIDTH - 10) / 2, 18, 33]
    for (let start = 0; start < series.length; start += 2) {
      room(gap)
      series.slice(start, start + 2).forEach(({ name, average, note, dates, values }, i) => {
        const left = LEFT + i * (wide + 10)
        write(fit(name, wide - 32), left, y, { bold: true })
        write(average, left + wide, y, { size: 9, align: 'right' })
        const base = y + 3 + tall
        const days = dates.map((date) => Date.parse(date))
        const span = days.at(-1)! - days[0]!
        const trend = trendOf(dates, values)
        const chart = trend ? wide - NOTE : wide
        const x = (at: number) => left + (span === 0 ? chart / 2 : ((days[at]! - days[0]!) / span) * chart)
        const at = (value: number) => base - (value / Math.max(1, ...values)) * tall
        pdf.setDrawColor(LINE).setLineWidth(0.3).line(left, base, left + chart, base)
        pdf.setDrawColor(color).setLineWidth(0.6).setLineJoin('round')
        values.forEach((value, n) => n > 0 && pdf.line(x(n - 1), at(values[n - 1]!), x(n), at(value)))
        if (trend) {
          dashed([left, at(trend.line[0])], [left + chart, at(trend.line[1])])
          trendNote(trend, left + chart + 2, Math.min(base - 3, Math.max(base - tall + 3, at(trend.line[1]))))
        }
        write(note, left, base + 4, { size: 8, ink: MUTED })
      })
      y += gap
    }
  }

  function drawWeeks({ marks, dates = [], columns, trend: withTrend }: Section) {
    const ticks = axisTicks(Math.max(...marks.map((mark) => mark.value)))
    const top = ticks.at(-1)!
    const height = 38
    const base = y + height
    const left = LEFT + 9
    const days = dates.map((date) => Date.parse(date))
    const span = days.at(-1)! - days[0]!
    const trend = withTrend ? trendOf(dates, marks.map((mark) => mark.value)) : null
    const end = LEFT + WIDTH - (trend ? NOTE : 0)
    const x = (i: number) => (span === 0 ? LEFT + WIDTH / 2 : left + 2 + ((days[i]! - days[0]!) / span) * (end - left - 8))
    const at = (value: number) => base - (value / top) * height
    for (const tick of ticks) {
      pdf.setDrawColor(LINE).setLineWidth(0.2).line(left, at(tick), end, at(tick))
      write(String(tick), left - 2, at(tick) + 1.2, { size: 8, ink: MUTED, align: 'right' })
    }
    pdf.setDrawColor(color).setLineWidth(0.7).setLineJoin('round')
    marks.forEach((mark, i) => i > 0 && pdf.line(x(i - 1), at(marks[i - 1]!.value), x(i), at(mark.value)))
    pdf.setFillColor(color)
    marks.forEach((mark, i) => pdf.circle(x(i), at(mark.value), marks.length > 30 ? 0.6 : 1, 'F'))
    if (trend) {
      dashed([x(0), at(trend.line[0])], [x(marks.length - 1), at(trend.line[1])])
      trendNote(trend, end + 2, Math.min(base - 3, Math.max(y + 3, at(trend.line[1]))))
      write(`- - -  ${trend.range}`, LEFT + WIDTH, y - 4, { size: 8, ink: MUTED, align: 'right' })
    }
    y = base + 8

    // Angka setiap minggu, tiga kolom ke samping.
    const rows = Math.ceil(marks.length / 3)
    const column = WIDTH / 3
    room(6 + Math.min(rows, 8) * 5)
    for (let i = 0; i < Math.min(3, Math.ceil(marks.length / rows)); i++) {
      write(columns[0]!, LEFT + i * column, y, { size: 8, ink: MUTED })
      write(columns[1]!, LEFT + (i + 1) * column - 8, y, { size: 8, ink: MUTED, align: 'right' })
    }
    y += 5
    for (let row = 0; row < rows; row++) {
      room(5)
      for (let i = 0; i < 3; i++) {
        const mark = marks[row + i * rows]
        if (!mark) continue
        write(mark.label, LEFT + i * column, y, { size: 9 })
        write(mark.shown, LEFT + (i + 1) * column - 8, y, { size: 9, bold: true, align: 'right' })
      }
      y += 5
    }
  }

  /** Empat angka sebaris. Angka rupiah lebih panjang, jadi hurufnya lebih kecil. */
  function drawStats(stats: Stat[]) {
    for (let start = 0; start < stats.length; start += 4) {
      room(24)
      stats.slice(start, start + 4).forEach((item, i) => {
        const x = LEFT + i * (WIDTH / 4)
        write(item.shown, x, y + 8, { size: item.shown.length > 9 ? 15 : 22, bold: true })
        pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(MUTED)
        pdf.text(pdf.splitTextToSize(plain(item.label), WIDTH / 4 - 4) as string[], x, y + 13)
      })
      y += 24
    }
  }

  function drawTable({ columns, rows }: Section) {
    const size = columns.length > 8 ? 7 : 8
    const shown = (value: Cell, column: number) => (value === null ? '' : columns[column] === text.report.service.columns.offering ? rupiah(Number(value)) : String(value))
    // Kolom paling sempit selebar kata terpanjangnya, supaya kata dan rupiah tidak terpotong. Sisa lebarnya dibagi menurut panjang isinya.
    pdf.setFont('helvetica', 'bold').setFontSize(size)
    const measure = (value: string) => pdf.getTextWidth(plain(value)) + 2.6
    const needs = columns.map((column, i) => {
      const cells = [...new Set([column, ...rows.map((row) => shown(row[i]!, i))])]
      const least = Math.max(...cells.flatMap((value) => value.split(' ')).map(measure))
      return { least, extra: Math.min(60, Math.max(...cells.map(measure))) - least + 0.1 }
    })
    const spare = WIDTH - needs.reduce((sum, { least }) => sum + least, 0)
    const extras = needs.reduce((sum, { extra }) => sum + Math.max(0, extra), 0)
    const widths = needs.map(({ least, extra }) => least + (spare * Math.max(0, extra)) / extras)
    const x = widths.map((_, i) => LEFT + widths.slice(0, i).reduce((sum, width) => sum + width, 0))
    const line = size * 0.42
    const draw = (cells: string[], bold: boolean) => {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
      const lines = cells.map((value, i) => pdf.splitTextToSize(plain(value), widths[i]! - 2) as string[])
      const height = Math.max(...lines.map((item) => item.length)) * line + 2
      if (y + height > BOTTOM) {
        pdf.addPage()
        y = 22
        if (!bold) draw(columns, true)
      }
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(bold ? MUTED : INK)
      lines.forEach((item, i) => pdf.text(item, x[i]!, y))
      y += height
      pdf.setDrawColor(LINE).setLineWidth(0.2).line(LEFT, y - line - 0.4, LEFT + WIDTH, y - line - 0.4)
    }
    draw(columns, true)
    for (const row of rows) draw(row.map(shown), false)
  }

  write(file.title, LEFT, y, { size: 20, bold: true })
  write(file.range, LEFT, (y += 8), { size: 12 })
  write(
    [file.through && `${text.report.file.through}: ${file.through}`, `${text.report.file.made}: ${file.made}`].filter(Boolean).join('.  '),
    LEFT,
    (y += 6),
    { size: 9, ink: MUTED },
  )
  y += 12

  for (const part of file.parts) {
    room(50)
    write(part.title, LEFT, y, { size: 15, bold: true })
    y += 6
    if (part.note) {
      pdf.setFont('helvetica', 'normal').setFontSize(9)
      for (const line of pdf.splitTextToSize(plain(part.note), WIDTH) as string[]) {
        write(line, LEFT, y, { size: 9, ink: MUTED })
        y += 4
      }
    }
    const stats = [...(part.stats ?? []), ...(part.more ?? [])]
    if (stats.length > 0) drawStats(stats)
    y += 4
    for (const section of part.sections) {
      // LP-5: nama anak tidak pernah masuk PDF.
      if (section.kids || (section.marks.length === 0 && section.rows.length === 0)) continue
      const listed = section.kind === 'bars' || section.kind === 'people'
      room(listed ? 10 + Math.min(section.marks.length, 8) * 7 : section.kind === 'table' ? 30 : 62)
      write(section.title, LEFT, y, { size: 12, bold: true })
      if (section.about) write(section.about, LEFT, (y += 5), { size: 9, ink: MUTED })
      y += 8
      if (listed) drawBars(section)
      else if (section.kind === 'months' || section.kind === 'steps') drawMonths(section)
      else if (section.kind === 'trends') drawTrends(section)
      else if (section.kind === 'table') drawTable(section)
      else drawWeeks(section)
      y += 6
    }
  }

  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    write(text.report.file.page(page, pages), LEFT + WIDTH, PAGE.height - 9, { size: 8, ink: MUTED, align: 'right' })
  }
  return pdf.output('blob')
}
