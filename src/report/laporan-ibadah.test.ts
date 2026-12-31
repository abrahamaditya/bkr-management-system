// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { ServiceReportRow } from '../data/api'
import { reportsIn, serviceReportsPart, type ReportFile } from './content'
import { createExcel } from './excel'
import { createPdf } from './pdf'

const row = (date: string, name: string, more: Partial<ServiceReportRow> = {}): ServiceReportRow => ({
  id: `${date} ${name}`, date, name, status: 'ditandatangani', present: 18,
  numbers: { kids: 20, hall: null, companions: 5, helpers: 12, offering: 1_000_000, signer: 'Hana Contoh', changes: [] },
  ...more,
} as ServiceReportRow)
const rows = [
  row('2026-12-27', 'Ibadah Reguler I'),
  row('2026-12-27', 'Ibadah Reguler II', { numbers: { kids: 11, hall: 3, companions: 2, helpers: 9, offering: 500_000, signer: 'Hana Contoh', changes: [{ task: 'WL 1', planned: ['Ana'], served: ['Budi'] }] } }),
  row('2026-12-20', 'Ibadah Reguler I', { status: 'menunggu', numbers: null }),
  row('2026-11-29', 'Ibadah Reguler I', { numbers: { kids: 25, hall: 5, companions: 6, helpers: 12, offering: 750_000, signer: 'Hana Contoh', changes: [] } }),
]
const file = (superadmin: boolean): ReportFile => ({ title: 'Laporan BKR Modernland', range: 'Tahun 2026', through: '27 Des 2026', made: '27 Des 2026', name: '2026', times: [], former: [], parts: [serviceReportsPart(rows, superadmin)] })

describe('Laporan ibadah di menu Laporan', () => {
  it('LI-18 rata-rata dan totalnya hanya dari laporan yang sudah ditandatangani', () => {
    const part = serviceReportsPart(rows, true)
    expect(part.stats!.map((item) => item.shown)).toEqual(['18,7', '4,3', '11', '4', expect.stringMatching(/^Rp\s?2\.250\.000$/)])
    expect(part.sections[0]!.marks.map((item) => item.value)).toEqual([0, 1, 0, 3])
  })
  it('mengikuti rentang tanggal dan kegiatan yang dipilih', () => {
    expect(reportsIn(rows, { from: '2026-12-01', to: '2026-12-31', names: ['Ibadah Reguler I'] }).map((item) => item.date)).toEqual(['2026-12-27', '2026-12-20'])
  })
  it('LI-12 kakak pembina tidak mendapat angka persembahan di layar, PDF, maupun Excel', async () => {
    expect(JSON.stringify(serviceReportsPart(rows, false))).not.toMatch(/ersembahan|Rp|1000000|500000|750000/)
    const all = async (superadmin: boolean) => {
      const files = unzipSync(new Uint8Array(await (await createExcel(file(superadmin), { columns: ['Nama'], rows: [] })).arrayBuffer()))
      return Object.fromEntries(Object.entries(files).map(([path, data]) => [path, strFromU8(data)]))
    }
    const [open, closed] = [await all(true), await all(false)]
    expect(Object.values(open).join('')).toContain('1000000')
    expect(Object.values(closed).join('')).not.toMatch(/ersembahan|1000000|500000|750000/)
    const names = [...open['xl/workbook.xml']!.matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((match) => match[1])
    // Nama sheet dibatasi 31 huruf, jadi judul yang lebih panjang akan terpotong.
    expect(names).toEqual(['Ringkasan', ...serviceReportsPart(rows, true).sections.map((section) => section.title), 'Kehadiran Anak'])
    const pdf = await createPdf(file(false), '#0b5fdb').text()
    expect(pdf).toContain('Rincian Laporan Ibadah')
    expect(pdf).not.toMatch(/ersembahan|Rp/)
    const full = await createPdf(file(true), '#0b5fdb').text()
    // Tanggal dan rupiah di tabel tidak terpotong ke baris berikutnya.
    for (const whole of ['Rp2.250.000', '27 Des 2026', 'Rp1.000.000', 'Selisih', 'Persembahan']) expect(full).toContain(`(${whole})`)
  })
})
