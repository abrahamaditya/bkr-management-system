// @vitest-environment node
import { strFromU8, unzlibSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { ReportContent, ReportTask, ServiceReport } from '../data/api'
import { assistantsOf, isReplaced, missingIn, servants, teachersOf, weekOfMonth } from '../domain/service-report'
import { offeringPdf, serviceReportPdf } from './service-pdf'

const person = (name: string) => ({ id: name.toLowerCase(), name })
const task = (section: string, name: string, planned: string[], served: string[]): ReportTask => ({ section, name, note: null, planned: planned.map(person), served: served.map(person) })
const content: ReportContent = {
  classes: [
    { name: 'Kelas Kecil', kids: 12, lesson: 'Kelahiran Yesus', activity: 'Mewarnai' },
    { name: 'Kelas Balita (TK A dan TK B)', kids: 9, lesson: '', activity: '' },
  ],
  tasks: [
    task('PW', 'WL 1', ['Ana'], ['Budi']),
    task('Pengajaran', 'Kelas Kecil', ['Citra'], ['Citra']),
    task('Pengajaran', 'Asisten Kelas Kecil 1', ['Dodi'], ['Dodi']),
    task('Pengajaran', 'Asisten Kelas Kecil 2', [], ['Budi']),
    task('Pengajaran', 'Kelas Balita (TK A dan TK B)', [], ['Eka']),
    task('Pengajaran', 'Asisten Kelas Balita', [], ['Fani']),
    task('Laporan', 'Hitung Persembahan', [], ['Gita']),
  ],
  hall: null,
  companions: 5,
  receiver: '',
  remarks: '',
}
const report = (name: string, more: Partial<ServiceReport> = {}): ServiceReport => ({
  service: { id: name, name, date: '2026-12-27', time: '07:30', present: 20 },
  status: 'ditandatangani', version: 1, content, offering: 1_250_000, offeringFilled: true, note: null,
  updatedAt: null, updatedBy: null, submittedAt: null, submittedBy: null,
  signedAt: '2026-12-27T02:30:00Z', signer: { name: 'Hana Contoh', post: 'koordinator', strokes: 'M100 100L200 200L300 100' },
  ...more,
} as ServiceReport)

/** Tulisan di PDF, dan banyaknya halaman. */
async function read(pdf: Blob) {
  const bytes = Buffer.from(await pdf.arrayBuffer())
  const raw = bytes.toString('latin1')
  const streams = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].flatMap(([, body]) => {
    try {
      return [strFromU8(unzlibSync(Buffer.from(body!, 'latin1')), true)]
    } catch {
      return []
    }
  })
  const words = [...streams.join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((match) => match[1]!.replace(/\\(.)/g, '$1')).join(' ')
  return { words, pages: raw.match(/\/Type \/Page\b/g)!.length }
}

describe('Lembar laporan ibadah', () => {
  it('LI-13 Laporan Ibadah Anak berisi angka, nama yang melayani, dan tanda tangannya', async () => {
    const { words, pages } = await read(serviceReportPdf(report('Ibadah Reguler I'), content, null))
    expect(pages).toBe(1)
    for (const expected of ['GBI MODERNLAND', '07.30 WIB', 'Minggu ke-IV', 'WL 1: Budi', 'Citra', 'Kelahiran Yesus', '21', 'Rp1.250.000', 'Gita', 'Hana Contoh', 'Koordinator Ibadah Reguler I']) expect(words, expected).toContain(expected)
  })
  it('LI-12 jumlah persembahan tidak tertulis untuk yang tidak boleh melihatnya', async () => {
    const { words } = await read(serviceReportPdf(report('Ibadah Reguler I', { offering: null }), content, null))
    expect(words).toContain('Hanya terlihat koordinator dan Super Admin')
    expect(words).not.toContain('Rp')
  })
  it('LI-13 enam ibadah dengan banyak kelas tetap satu lembar, dan yang belum dilengkapi tetap terlihat', async () => {
    const many = { ...content, classes: Array.from({ length: 12 }, (_, i) => ({ name: `Kelas ${i + 1}`, kids: i, lesson: '', activity: '' })) }
    const all = ['I', 'II', 'III', 'IV', 'V'].map((n) => report(`Ibadah Reguler ${n}`, { content: many }))
    const { words, pages } = await read(offeringPdf('2026-12-27', [...all, report('Ibadah Reguler VI', { status: 'belum', content: null, offering: null, signer: null, signedAt: null })]))
    expect(pages).toBe(1)
    for (const expected of ['Kelas 12', 'Ibadah Reguler VI', 'Belum dilengkapi', 'Koordinator Reguler I']) expect(words, expected).toContain(expected)
  })
})

describe('Hitungan laporan ibadah', () => {
  it('LI-2 sampai LI-4 pergantian, guru, asisten, dan jumlah kakak yang melayani', () => {
    expect(content.tasks.filter(isReplaced).map((item) => item.name)).toEqual(['WL 1'])
    const names = (people: { name: string }[]) => people.map((item) => item.name)
    expect(content.classes.map((item) => [names(teachersOf(content, item)), names(assistantsOf(content, item))])).toEqual([[['Citra'], ['Dodi', 'Budi']], [['Eka'], ['Fani']]])
    // Budi punya dua tugas, tetapi dihitung sekali.
    expect(servants(content)).toHaveLength(6)
  })
  it('LI-6 yang wajib diisi', () => {
    expect(missingIn(content, true)).toEqual([])
    expect(missingIn({ ...content, classes: [], companions: null, tasks: [] }, false).map((item) => item.type)).toEqual(['classes', 'companions', 'offering', 'counters'])
  })
  it('minggu keberapa dalam bulannya', () => {
    expect(['2026-12-06', '2026-12-13', '2026-12-27', '2027-01-31'].map(weekOfMonth)).toEqual(['I', 'II', 'IV', 'V'])
  })
})
