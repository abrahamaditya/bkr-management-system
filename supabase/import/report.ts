import writeExcelFile from 'write-excel-file/node'
import type { Finding, Value } from './convert.ts'
import type { Check } from './load.ts'
import type { OldData } from './read.ts'

const TITLE = { arcadia: 'Arcadia', mdl: 'Modernland' }
const bold = (value: string) => ({ value, fontWeight: 'bold' as const })
const widths = (rows: Value[][]) => rows[0]!.map((_, i) => ({ width: Math.min(60, 3 + Math.max(...rows.map((row) => String(row[i] ?? '').length))) }))

/** Berisi nama dan nomor HP anak. Jangan disimpan di dalam repo. */
export async function writeReport(path: string, old: OldData, checks: Check[], findings: Finding[]) {
  const columns = ['Yang dicocokkan', 'Aplikasi lama', 'Aplikasi baru', 'Yang isinya berbeda']
  const summary: Value[][] = checks.map((check) => [check.label, check.old, check.new, check.different])
  const list: Value[][] = findings.map((finding) => [finding.title, finding.rows.length, finding.note])
  await writeExcelFile([
    {
      sheet: 'Ringkasan',
      data: [
        [bold(`Pindah data BKR ${TITLE[old.branch]}, ekspor ${old.exportedOn}`)], [],
        columns.map(bold), ...summary, [],
        ['Daftar', 'Jumlah', 'Keterangan'].map(bold), ...list,
      ],
      columns: [{ width: 34 }, { width: 16 }, { width: 16 }, { width: 22 }],
    },
    ...findings.map((finding) => ({
      sheet: finding.title.slice(0, 31),
      data: [finding.columns.map(bold), ...finding.rows],
      columns: widths([finding.columns, ...finding.rows]),
      stickyRowsCount: 1,
    })),
  ]).toFile(path)
}
