import writeExcelFile from 'write-excel-file/universal-single-thread'
import { text } from '../text/id'
import type { Cell, ReportFile } from './content'

const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const head = (columns: string[]) => columns.map((value) => ({ value, fontWeight: 'bold' as const }))
/** Lebar kolom mengikuti isi yang terpanjang. */
const widths = (rows: Cell[][]) =>
  rows[0]!.map((_, i) => ({ width: Math.min(48, 3 + Math.max(...rows.map((row) => String(row[i] ?? '').length))) }))
const sheet = (name: string, columns: string[], rows: Cell[][]) => ({
  // Excel menolak nama sheet yang lebih dari 31 huruf.
  sheet: name.slice(0, 31),
  data: [head(columns), ...rows],
  columns: widths([columns, ...rows]),
  stickyRowsCount: 1,
})

export async function createExcel(file: ReportFile, kids: { columns: string[]; rows: Cell[][] }): Promise<Blob> {
  const t = text.report
  const summary: Cell[][] = [
    [t.file.range, file.range],
    [t.file.through, file.through],
    [t.file.made, file.made],
    ...[...file.stats, ...file.parts.flatMap((part) => part.stats ?? [])].map((item) => [item.label, item.value]),
  ]
  const buffer = await writeExcelFile([
    { ...sheet(t.file.summary, [file.title, ''], summary), stickyRowsCount: 0 },
    ...file.parts.flatMap((part) => part.sections.map((section) => sheet(section.title, section.columns, section.rows))),
    sheet(t.file.kids, kids.columns, kids.rows),
  ]).toArrayBuffer()
  return new Blob([buffer], { type: TYPE })
}
