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
    [t.file.range, file.range, null],
    [t.file.through, file.through, null],
    [t.file.made, file.made, null],
    ...file.parts.flatMap((part): Cell[][] => [
      ...[...(part.stats ?? []), ...(part.more ?? [])].map((item): Cell[] => [part.title, item.label, item.value]),
      ...(part.remark ? [[part.title, part.remark, null]] : []),
    ]),
  ]
  const buffer = await writeExcelFile([
    { ...sheet(t.file.summary, [file.title, '', ''], summary), stickyRowsCount: 0 },
    ...file.parts.flatMap((part) =>
      part.sections.filter((section) => section.rows.length > 0).map((section) => sheet(section.title, section.sheet?.columns ?? section.columns, section.sheet?.rows ?? section.rows)),
    ),
    sheet(t.file.kids, kids.columns, kids.rows),
  ]).toArrayBuffer()
  return new Blob([buffer], { type: TYPE })
}
