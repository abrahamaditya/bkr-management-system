import { describe, expect, it } from 'vitest'
import type { AttendanceReport } from '../data/api'
import { attendancePart, hoursOf } from './attendance'

type Dates = AttendanceReport['byName'][number]['dates']
const START = Date.parse('2026-01-11')
/** Satu ibadah setiap minggu, mulai minggu ke-`from`. */
const weekly = (times: string[], from = 0): Dates => times.map((time, i) => [new Date(START + (from + i) * 7 * 86_400_000).toISOString().slice(0, 10), 20, time])
const repeat = (time: string, n: number) => Array<string>(n).fill(time)
const reportOf = (services: Record<string, Dates>): AttendanceReport => {
  const all = Object.values(services).flat().map(([date]) => date).sort()
  return {
    months: [], through: all.at(-1)!, services: all.length, days: 1, attendance: 20, kids: 1, average: 20, newKids: 0, serviceAverage: 20, countedFrom: [], registered: [], names: Object.keys(services), scans: 0, times: [], former: [], helpers: [],
    weeks: [{ first: all[0]!, last: all[0]!, kids: 20, missing: false }],
    byName: Object.entries(services).map(([name, dates]) => ({ name, held: dates.length, attendance: 20, average: 20, dates, incomplete: [] })),
  }
}
const HAS = { branch: 'mdl', scan: false, helpers: false, groups: false, cards: false } as const
const byDate = (name: string, dates: Dates, base: AttendanceReport) =>
  attendancePart(reportOf({ [name]: dates }), [], '2026-12-27', 'ibadah', HAS, { base }).sections[0]!

describe('LP-15 jam ibadah di Rekap', () => {
  const four = weekly([...repeat('13:30', 6), '13:23', ...repeat('13:30', 20), '16:00', '13:30'])
  const five = weekly([...repeat('17:00', 18), '17:04', '17:00', ...repeat('16:30', 9), '18:30', '16:30'])
  const six = weekly(repeat('18:30', 8), 20)
  const base = reportOf({ 'Ibadah Reguler IV': four, 'Ibadah Reguler V': five, 'Ibadah Reguler VI': six })

  it('selingan satu dua minggu tidak dianggap pindah jam', () => {
    expect(hoursOf(four).map(({ time }) => time)).toEqual(['13:30'])
    expect(hoursOf(five)).toEqual([{ time: '17:00', from: '2026-01-11' }, { time: '16:30', from: '2026-05-31' }])
    expect(hoursOf(weekly([...repeat('08:30', 3), '16:00', '08:30', '08:30', ...repeat('07:30', 5)])).map(({ time }) => time)).toEqual(['08:30', '07:30'])
    expect(hoursOf(weekly(['09:00', '10:00', '10:00'])).map(({ time }) => time)).toEqual(['10:00'])
  })
  it('jamnya ditulis di bawah judul, beserta sejak kapan pindah atau mulai', () => {
    expect(byDate('Ibadah Reguler IV', four, base).about).toBe('Pukul 13.30')
    expect(byDate('Ibadah Reguler V', five, base).about).toBe('Pukul 16.30 sejak 31 Mei 2026, sebelumnya 17.00')
    expect(byDate('Ibadah Reguler VI', six, base).about).toBe('Pukul 18.30, mulai 31 Mei 2026')
  })
  it('LP-17 tanggal mulainya ditulis di halaman ibadah itu dan di gabungannya, juga untuk Excel', () => {
    const counted = { ...base, countedFrom: [['Ibadah Reguler IV', '2026-05-31']] as [string, string][] }
    const page = (view: 'anak' | 'semua', chosen: boolean) => attendancePart(counted, [], '2026-12-27', view, HAS, { base: counted, chosen })
    const starts = 'Ibadah Reguler IV dihitung mulai 31 Mei 2026.'
    expect(attendancePart({ ...reportOf({ 'Ibadah Reguler IV': four }), countedFrom: counted.countedFrom }, [], '2026-12-27', 'ibadah', HAS, { base: counted }).remark).toBe(starts)
    expect(page('semua', false).remark).toBe(`${starts} Kehadiran sebelumnya tetap masuk total kehadiran.`)
    expect(page('semua', true).remark).toBe(starts)
    expect(page('semua', true).note).toMatch(/2026\. Ibadah Reguler IV dihitung mulai 31 Mei 2026\.$/)
    // Di halaman Anak semua kehadiran ikut, kecuali ibadahnya dipilih.
    expect(page('anak', false).note).not.toContain('dihitung mulai')
    expect(page('anak', true).note).toContain(starts)
  })
  it('ibadah yang hanya sekali tidak ditulis mulai kapan', () => {
    expect(byDate('Ibadah Jumat Agung', weekly(['09:00'], 12), base).about).toBe('Pukul 09.00')
  })
  it('tidak berubah kalau yang dilihat hanya sebagian tanggalnya', () => {
    expect(byDate('Ibadah Reguler V', five.slice(0, 2), base).about).toBe('Pukul 16.30 sejak 31 Mei 2026, sebelumnya 17.00')
  })
  it('tanggal yang jamnya jauh dari biasanya menyebut jamnya, dan Excel memuat jam setiap tanggal', () => {
    const labels = byDate('Ibadah Reguler V', five, base).marks.map((mark) => mark.label)
    expect(labels.filter((label) => label.includes('pukul'))).toEqual(['2 Agu, pukul 18.30'])
    expect(byDate('Ibadah Reguler V', five, base).sheet).toMatchObject({ columns: ['Tanggal', 'Jam mulai', 'Anak hadir'], rows: expect.arrayContaining([['2026-08-02', '18.30', 20], ['2026-01-11', '17.00', 20]]) })
  })
})
