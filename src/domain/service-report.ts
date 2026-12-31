// Laporan ibadah (LI-1 sampai LI-18). Syarat lengkapnya sama dengan private.report_complete di database.
import type { ReportClass, ReportContent, ReportStatus, ReportTask, Servant } from '../data/api'

/** LI-1: Menara Doa tidak punya laporan ibadah. */
export const hasReport = (serviceName: string) => !/menara doa/i.test(serviceName)

/** Yang isinya masih bisa diubah. */
export const EDITABLE: ReportStatus[] = ['belum', 'draf', 'penyesuaian']
export const isEditable = (status: ReportStatus) => EDITABLE.includes(status)

/** LI-6: penghitung persembahan ditulis sebagai tugas, supaya terisi sendiri dari jadwal. */
export const isCounting = (task: ReportTask) => /^hitung persembahan/i.test(task.name)
export const totalKids = (content: ReportContent) => content.classes.reduce((sum, item) => sum + (item.kids ?? 0), 0)

const keyOf = (person: Servant) => person.id ?? person.name.trim().toLowerCase()
/** LI-4: satu orang dihitung sekali walaupun tugasnya beberapa. */
export const servants = (content: ReportContent) => [...new Map(content.tasks.flatMap((task) => task.served).map((person) => [keyOf(person), person])).values()]
/** Ada pergantian dari jadwalnya. Tugas yang belum pernah dijadwalkan tidak dihitung sebagai pergantian. */
export const isReplaced = ({ planned, served }: ReportTask) => {
  const names = new Set(served.map(keyOf))
  return planned.length > 0 && (planned.length !== served.length || planned.some((person) => !names.has(keyOf(person))))
}
export const namesOf = (people: Servant[]) => people.map((person) => person.name).join(', ')

const ROMAN = ['I', 'II', 'III', 'IV', 'V']
export const weekOfMonth = (date: string) => ROMAN[Math.ceil(Number(date.slice(8, 10)) / 7) - 1]!

const assistantOf = (task: ReportTask, item: ReportClass) => {
  if (!/^asisten/i.test(task.name)) return false
  // "Asisten Kelas Kecil 1" untuk Kelas Kecil, dan "Asisten Kelas Balita" untuk Kelas Balita (TK A).
  const name = task.name.replace(/^asisten\s*/i, '').toLowerCase()
  const own = item.name.toLowerCase()
  return own.startsWith(name) || name.startsWith(own)
}
export const teachersOf = (content: ReportContent, item: ReportClass) =>
  content.tasks.filter((task) => task.name.toLowerCase() === item.name.toLowerCase() || /^firman$/i.test(task.name)).flatMap((task) => task.served)
export const assistantsOf = (content: ReportContent, item: ReportClass) => content.tasks.filter((task) => assistantOf(task, item)).flatMap((task) => task.served)

/** LI-6: yang wajib terisi sebelum laporannya dikirim. */
export interface Missing {
  type: 'classes' | 'kids' | 'companions' | 'offering' | 'counters'
  name?: string
}
export function missingIn(content: ReportContent, offeringFilled: boolean): Missing[] {
  return [
    ...(content.classes.length === 0 ? [{ type: 'classes' as const }] : []),
    ...content.classes.filter((item) => item.kids === null).map((item) => ({ type: 'kids' as const, name: item.name })),
    ...(content.companions === null ? [{ type: 'companions' as const }] : []),
    ...(offeringFilled ? [] : [{ type: 'offering' as const }]),
    ...(content.tasks.some((task) => isCounting(task) && task.served.length > 0) ? [] : [{ type: 'counters' as const }]),
  ]
}

/** Urutan mengisinya. Satu langkah satu hal. */
export const REPORT_STEPS = ['anak', 'pengajaran', 'pelayan', 'persembahan', 'periksa'] as const
export type ReportStep = (typeof REPORT_STEPS)[number]
export const stepOf = ({ type }: Missing): ReportStep => (type === 'offering' || type === 'counters' ? 'persembahan' : 'anak')
/** Laporan yang dibuka lagi melanjutkan dari yang belum diisi. */
export function openingStep(content: ReportContent, missing: Missing[]): ReportStep {
  if (missing.length === 0) return 'periksa'
  if (stepOf(missing[0]!) === 'anak') return 'anak'
  return content.classes.some((item) => item.lesson.trim() || item.activity.trim()) ? 'persembahan' : 'pengajaran'
}

/** Dirapikan dengan cara yang sama seperti di database, jadi isinya bisa dibandingkan. */
export const tidyReport = (content: ReportContent): ReportContent => ({
  ...content,
  classes: content.classes.map((item) => ({ ...item, name: item.name.trim(), lesson: item.lesson.trim(), activity: item.activity.trim() })),
  receiver: content.receiver.trim(),
  remarks: content.remarks.trim(),
})
