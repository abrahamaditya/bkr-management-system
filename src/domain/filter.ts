// Filter daftar: cara menulisnya di alamat halaman, mencocokkan, dan menyebutkannya lagi.
import { text } from '../text/id'

export interface Choice<T> {
  id: string
  label: string
  test: (item: T) => boolean
}
export type FilterField<T> = { key: string; label: string } & (
  | { kind: 'choice'; choices: Choice<T>[]; /** Ditampilkan sebagai dropdown, untuk pilihan yang banyak. */ menu?: string }
  | { kind: 'number'; unit: string; of: (item: T) => number | null }
  | { kind: 'date'; of: (item: T) => string | null; future?: boolean }
)
export interface SortOption<T> {
  id: string
  label: string
  compare: (a: T, b: T) => number
}
/** Isi satu filter: ID pilihan, atau satu rentang seperti "5..20", "5..", dan "..20". */
export type FilterValue = string[]

export const joinRange = (from: string, to: string): FilterValue => (from || to ? [`${from}..${to}`] : [])
export function splitRange([value = '..']: FilterValue): [string, string] {
  const [from = '', to = ''] = value.split('..')
  return [from, to]
}

const NUMBER = /^\d+([.,]\d+)?$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Yang tidak dikenal dibuang, karena alamat halaman bisa disimpan lama atau diubah orang. */
export function cleanValue<T>(field: FilterField<T>, raw: string[]): FilterValue {
  if (field.kind === 'choice') return field.choices.filter((choice) => raw.includes(choice.id)).map((choice) => choice.id)
  const [from, to] = splitRange(raw).map((part) => ((field.kind === 'number' ? NUMBER : DATE).test(part) ? part.replace(',', '.') : '')) as [string, string]
  return joinRange(from, to)
}

export function matches<T>(field: FilterField<T>, value: FilterValue): (item: T) => boolean {
  if (value.length === 0) return () => true
  if (field.kind === 'choice') {
    const picked = field.choices.filter((choice) => value.includes(choice.id))
    return (item) => picked.some((choice) => choice.test(item))
  }
  const [from, to] = splitRange(value)
  if (field.kind === 'date') {
    return (item) => {
      const date = field.of(item)
      return date !== null && (!from || date >= from) && (!to || date <= to)
    }
  }
  return (item) => {
    const n = field.of(item)
    return n !== null && (!from || n >= Number(from)) && (!to || n <= Number(to))
  }
}

export type Filters = Record<string, FilterValue>
/** except: filter yang diabaikan, untuk menghitung isi setiap pilihannya. */
export const applyFilters = <T>(items: T[], fields: FilterField<T>[], values: Filters, except?: string) => {
  const tests = fields.filter((field) => field.key !== except && values[field.key]?.length).map((field) => matches(field, values[field.key]!))
  return tests.length > 0 ? items.filter((item) => tests.every((test) => test(item))) : items
}

/** Untuk label seperti "Umur: 4-6 tahun, 7-9 tahun" dan "Jumlah hadir: 5 sampai 20 kali". */
export function describeValue<T>(field: FilterField<T>, value: FilterValue): string {
  if (field.kind === 'choice') return field.choices.filter((choice) => value.includes(choice.id)).map((choice) => choice.label).join(', ')
  const [from, to] = splitRange(value).map((part) => part && (field.kind === 'date' ? text.picker.shortDate(part) : Number(part).toLocaleString('id-ID'))) as [string, string]
  const unit = field.kind === 'number' ? field.unit : ''
  return text.filter.range(from, to, unit)
}

/** Urutan yang selalu sama untuk nama, dan yang kosong selalu di bawah. */
const numbered = new Intl.Collator('id', { numeric: true })
export const byText = <T>(of: (item: T) => string) => (a: T, b: T) => numbered.compare(of(a), of(b))
export const byValue = <T>(of: (item: T) => string | number | null, direction: 'naik' | 'turun', then: (a: T, b: T) => number) => (a: T, b: T) => {
  const [x, y] = [of(a), of(b)]
  if (x === y) return then(a, b)
  if (x === null) return 1
  if (y === null) return -1
  return (x < y ? -1 : 1) * (direction === 'naik' ? 1 : -1)
}
