import { describe, expect, it } from 'vitest'
import type { ReportContent } from '../data/api'
import { missingIn, openingStep, stepOf } from './service-report'

const COUNTING = { section: 'Ibadah', name: 'Hitung Persembahan', note: null, planned: [], served: [] }
const empty: ReportContent = {
  classes: [{ name: 'Kelas Kecil', kids: null, lesson: '', activity: '' }, { name: 'Kelas Besar', kids: null, lesson: '', activity: '' }],
  companions: null, hall: null, tasks: [COUNTING], receiver: '', remarks: '',
}
const counted: ReportContent = { ...empty, classes: empty.classes.map((item) => ({ ...item, kids: 5 })), companions: 2 }
const complete: ReportContent = { ...counted, tasks: [{ ...COUNTING, served: [{ id: null, name: 'Budi Santosa' }] }] }

describe('LI-6 langkah mengisi laporan', () => {
  it('yang kosong ditunjukkan di langkahnya masing-masing', () => {
    expect(missingIn(empty, false).map((item) => [item.type, item.name, stepOf(item)])).toEqual([
      ['kids', 'Kelas Kecil', 'anak'], ['kids', 'Kelas Besar', 'anak'], ['companions', undefined, 'anak'], ['offering', undefined, 'persembahan'], ['counters', undefined, 'persembahan'],
    ])
    expect(missingIn(complete, true)).toEqual([])
  })
  it('laporan yang dibuka lagi melanjutkan dari yang belum diisi', () => {
    const open = (content: ReportContent, offering = false) => openingStep(content, missingIn(content, offering))
    expect(open(empty)).toBe('anak')
    expect(open(counted)).toBe('pengajaran')
    expect(open({ ...counted, classes: counted.classes.map((item) => ({ ...item, lesson: 'Daud dan Goliat' })) })).toBe('persembahan')
    expect(open(complete, true)).toBe('periksa')
  })
})
