// Cari, filter, dan urutkan. Dipakai semua daftar, jadi caranya sama di setiap halaman.
import { ArrowUpDown, SlidersHorizontal, X } from 'lucide-react'
import { useDeferredValue, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useData } from '../data/provider'
import { applyFilters, cleanValue, describeValue, joinRange, splitRange, type FilterField, type Filters, type FilterValue, type SortOption } from '../domain/filter'
import { addDays, shiftMonth } from '../domain/calendar'
import { monthRange } from '../domain/report'
import { text } from '../text/id'
import { FIELD, SearchField } from './form'
import { DateField, MultiSelect, Select } from './picker'
import { Button, Chip, ChipRow, CountBadge, filterLook, Sheet } from './ui'

const copy = text.filter

export interface FilterTools<T> {
  query: string
  setQuery: (query: string) => void
  fields: FilterField<T>[]
  values: Filters
  set: (key: string, value: FilterValue) => void
  clear: () => void
  /** Banyaknya filter yang sedang dipakai, tanpa pencarian. */
  active: number
  /** Banyaknya data untuk setiap pilihan, setelah filter lain dan pencarian. Null kalau tidak bisa dihitung di sini. */
  countOf: ((field: FilterField<T>) => (id: string) => number) | null
}
export interface ListTools<T> extends FilterTools<T> {
  /** Kata cari yang menghasilkan shown, untuk ditandai di daftarnya. */
  search: string
  shown: T[]
  total: number
  sorts: SortOption<T>[]
  sort: string
  setSort: (id: string) => void
}

/** local: disimpan di layar itu saja, untuk formulir dan daftar kecil di dalam halaman lain. */
export function useFilters<T>(fields: FilterField<T>[], local = false): FilterTools<T> & { choice: (key: string) => string | null; choose: (key: string, value: string | null) => void } {
  const [address, setAddress] = useSearchParams()
  const [own, setOwn] = useState(() => new URLSearchParams())
  const params = local ? own : address
  const saved = params.get('cari') ?? ''
  const [query, setQuery] = useState(saved)
  const change = (edit: (params: URLSearchParams) => void) => {
    const next = new URLSearchParams(params)
    edit(next)
    if (local) setOwn(next)
    else setAddress(next, { replace: true })
  }
  // Safari membatasi seberapa sering alamat halaman boleh diganti, jadi ditunggu sampai selesai mengetik.
  useEffect(() => {
    if (query === saved) return
    const timer = setTimeout(() => change((next) => (query ? next.set('cari', query) : next.delete('cari'))), 400)
    return () => clearTimeout(timer)
  })
  const key = params.toString()
  const values = useMemo<Filters>(
    () => Object.fromEntries(fields.map((field) => [field.key, cleanValue(field, new URLSearchParams(key).getAll(field.key))])),
    [fields, key],
  )
  return {
    query, setQuery, fields, values,
    active: Object.values(values).filter((value) => value.length > 0).length,
    set: (name, value) => change((next) => {
      next.delete(name)
      for (const item of value) next.append(name, item)
    }),
    clear: () => {
      setQuery('')
      change((next) => ['cari', ...fields.map((field) => field.key)].forEach((name) => next.delete(name)))
    },
    countOf: null,
    choice: (name) => params.get(name),
    choose: (name, value) => change((next) => (value === null ? next.delete(name) : next.set(name, value))),
  }
}

/**
 * Filter disimpan di alamat halaman, jadi tidak hilang setelah membuka satu data lalu kembali, dan bisa dibagikan.
 * fields, sorts, dan match harus tetap sama selama isinya sama (useMemo atau di luar komponen).
 */
export function useList<T>(items: T[], { fields, sorts, match, local }: { fields: FilterField<T>[]; sorts?: SortOption<T>[]; match?: (item: T, query: string) => boolean; local?: boolean }): ListTools<T> {
  const tools = useFilters(fields, local)
  const { query, values } = tools
  const search = useDeferredValue(query).trim()
  const sort = sorts?.find((option) => option.id === tools.choice('urut')) ?? sorts?.[0]
  // Diurutkan lebih dulu, jadi mengetik dan memfilter tidak mengurutkan ulang.
  const sorted = useMemo(() => (sort ? [...items].sort(sort.compare) : items), [items, sort])
  const found = useMemo(() => (search && match ? sorted.filter((item) => match(item, search)) : sorted), [sorted, search, match])
  const shown = useMemo(() => applyFilters(found, fields, values), [found, fields, values])
  return {
    ...tools, search, shown, total: items.length,
    sorts: sorts ?? [],
    sort: sort?.id ?? '',
    setSort: (id) => tools.choose('urut', id === sorts?.[0]?.id ? null : id),
    countOf: (field) => {
      const rest = applyFilters(found, fields, values, field.key)
      return (id) => (field.kind === 'choice' ? rest.filter(field.choices.find((choice) => choice.id === id)!.test).length : 0)
    },
  }
}

/** Baris cari dan tombol filter, dengan filter yang sedang dipakai di bawahnya. */
export function FilterBar<T>({ tools, search, lead, small = false, quick, done }: { tools: FilterTools<T>; search?: string; /** Pilihan lain di tempat kolom cari. */ lead?: ReactNode; /** Tombolnya cukup tandanya, untuk panel yang sempit. */ small?: boolean; /** Filter yang pilihannya langsung terlihat. */ quick?: string; /** Tulisan di tombol penutup lembar filter. Null kalau tidak ada yang cocok. */ done: string | null }) {
  const [open, setOpen] = useState(false)
  const { fields, values, active } = tools
  const fast = fields.find((field) => field.key === quick)
  const used = fields.filter((field) => values[field.key]!.length > 0)
  return (
    <div className="space-y-3">
      <div className="flex items-stretch gap-2">
        {(search || lead) && <div className={`min-w-0 flex-1 ${search ? '' : 'lg:max-w-72'}`}>{search ? <SearchField label={search} value={tools.query} onChange={tools.setQuery} /> : lead}</div>}
        {fields.length > 0 && (
          <button
            type="button"
            aria-label={active > 0 ? `${copy.title}, ${copy.using(active)}` : copy.title}
            onClick={() => setOpen(true)}
            className={`relative inline-flex shrink-0 items-center justify-center gap-2 font-bold ${small ? 'size-11 rounded-2xl' : 'min-h-13 min-w-14 rounded-[1.25rem] px-3 sm:px-5'} ${filterLook(active > 0)}`}
          >
            <SlidersHorizontal size={small ? 20 : 22} strokeWidth={2.8} aria-hidden="true" />
            {!small && <span className={search ? 'max-sm:hidden' : ''}>{copy.title}</span>}
            <CountBadge count={active} filter className="absolute -top-2 -right-1.5" />
          </button>
        )}
      </div>
      {fast?.kind === 'choice' && (
        <ChipRow label={fast.label}>
          <Chip filter active={values[fast.key]!.length === 0} onClick={() => tools.set(fast.key, [])}>{copy.all}</Chip>
          {fast.choices.map((choice) => (
            <Chip filter key={choice.id} active={values[fast.key]!.includes(choice.id)} onClick={() => tools.set(fast.key, toggled(values[fast.key]!, choice.id))}>{choice.label}</Chip>
          ))}
        </ChipRow>
      )}
      {used.some((field) => field !== fast) && (
        <ul aria-label={copy.used} className="flex flex-wrap items-center gap-2">
          {used.filter((field) => field !== fast).map((field) => {
            const label = `${field.label}: ${describeValue(field, values[field.key]!)}`
            return (
              <li key={field.key} className="max-w-full">
                <button type="button" aria-label={copy.remove(label)} onClick={() => tools.set(field.key, [])} className={`flex min-h-10 max-w-full items-center gap-1.5 rounded-xl py-1 pr-2 pl-3 text-left leading-tight font-bold ${filterLook(true)}`}>
                  <span className="line-clamp-2 min-w-0">{label}</span>
                  <X size={18} strokeWidth={3.2} aria-hidden="true" className="shrink-0" />
                </button>
              </li>
            )
          })}
          <li><button type="button" onClick={tools.clear} className="min-h-10 rounded-xl px-2 font-bold text-muted underline underline-offset-4">{copy.clear}</button></li>
        </ul>
      )}
      {open && <FilterSheet tools={tools} done={done} onClose={() => setOpen(false)} />}
    </div>
  )
}

const toggled = (value: FilterValue, id: string) => (value.includes(id) ? value.filter((item) => item !== id) : [...value, id])

/** Banyaknya data dan urutannya, di atas daftar. note: siapa saja yang masuk daftar ini, di laptop satu baris dengan jumlahnya. */
export function ListCount<T>({ tools, count, note, children }: { tools: ListTools<T>; count: (n: number) => string; note?: string; children?: ReactNode }) {
  const { shown, total } = tools
  return (
    <div className="mt-5 mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 font-bold text-muted">
      <p role="status">{shown.length === total ? count(total) : copy.some(shown.length, count(total))}</p>
      {note && <p className="min-w-0 text-[0.95rem] leading-snug font-normal max-lg:order-last max-lg:basis-full max-lg:pb-2 lg:flex-1">{note}</p>}
      <span className="ml-auto flex min-w-0 items-center gap-2">
        {children}
        <SortPick tools={tools} />
      </span>
    </div>
  )
}

export const SortPick = <T,>({ tools: { sorts, sort, setSort } }: { tools: ListTools<T> }) =>
  sorts.length > 1 && (
    <span className="flex min-w-0 items-center gap-1.5">
      <ArrowUpDown size={16} strokeWidth={2.8} aria-hidden="true" className="shrink-0" />
      <Select look="text" label={copy.sort} options={sorts.map(({ id, label }) => ({ value: id, label }))} value={sort} onChange={setSort} />
    </span>
  )

/** Pesan waktu tidak ada yang cocok, dengan jalan keluarnya. */
export function NoMatch<T>({ tools, action, children }: { tools: FilterTools<T>; action?: ReactNode; children: string }) {
  return (
    <div className="py-10 text-center">
      <p className="text-lg font-bold text-muted">{children}</p>
      {(action || tools.active > 0 || tools.query) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {action}
          {(tools.active > 0 || tools.query) && <Button tone="plain" onClick={tools.clear}>{copy.clear}</Button>}
        </div>
      )}
    </div>
  )
}

/** Baris cari dan filter untuk satu daftar. */
export const ListBar = <T,>({ tools, count, ...props }: { tools: ListTools<T>; count: (n: number) => string; search?: string; lead?: ReactNode; small?: boolean; quick?: string }) => (
  <FilterBar tools={tools} done={tools.shown.length === 0 ? null : copy.show(count(tools.shown.length))} {...props} />
)

function FilterSheet<T>({ tools, done, onClose }: { tools: FilterTools<T>; done: string | null; onClose: () => void }) {
  return (
    <Sheet title={copy.title} long onClose={onClose}>
      <div className="-mx-6 mt-2 min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 pb-4">
        {tools.fields.map((field) => <Control key={field.key} tools={tools} field={field} />)}
      </div>
      <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-3 border-t border-line pt-4">
        <Button tone="plain" className="px-4 text-base" disabled={tools.active === 0 && !tools.query} onClick={tools.clear}>{copy.clearAll}</Button>
        <Button className="px-3 text-base" onClick={onClose}>{done ?? copy.nothing}</Button>
      </div>
    </Sheet>
  )
}

function Control<T>({ tools, field }: { tools: FilterTools<T>; field: FilterField<T> }) {
  const id = useId()
  const value = tools.values[field.key]!
  const set = (next: FilterValue) => tools.set(field.key, next)
  if (field.kind === 'choice') {
    const count = tools.countOf?.(field)
    return (
      <div role="group" aria-labelledby={id}>
        <h3 id={id} className="mb-2 text-lg leading-tight">{field.label}</h3>
        {field.menu ? (
          <MultiSelect label={field.label} placeholder={field.menu} value={value} onChange={set} options={field.choices.map((choice) => ({ value: choice.id, label: choice.label, hint: count && copy.has(count(choice.id)) }))} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {field.choices.map((choice) => {
              const n = count?.(choice.id)
              return (
                <Chip filter key={choice.id} active={value.includes(choice.id)} onClick={() => set(toggled(value, choice.id))} label={n === undefined ? undefined : copy.option(choice.label, n)}>
                  {choice.label} {n !== undefined && <span className={`ml-1 text-sm tabular-nums ${n === 0 ? 'opacity-60' : ''}`}>{n}</span>}
                </Chip>
              )
            })}
          </div>
        )}
      </div>
    )
  }
  const [from, to] = splitRange(value)
  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id} className="mb-2 text-lg leading-tight">{field.label}</h3>
      {field.kind === 'number' ? (
        <div className="grid grid-cols-2 gap-3">
          <NumberInput label={copy.from} example={text.examples.from} unit={field.unit} value={from} onChange={(next) => set(joinRange(next, to))} />
          <NumberInput label={copy.to} example={text.examples.to} unit={field.unit} value={to} onChange={(next) => set(joinRange(from, next))} />
        </div>
      ) : (
        <DateRange from={from} to={to} future={field.future} onChange={(a, b) => set(joinRange(a, b))} />
      )}
    </div>
  )
}

export function NumberInput({ label, example, unit, value, onChange }: { label: string; example: string; unit: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold text-muted">{label}</label>
      <span className={`flex items-center gap-2 px-3! focus-within:border-primary ${FIELD}`}>
        <input id={id} inputMode="numeric" autoComplete="off" maxLength={5} placeholder={example} value={value} onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))} className="w-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-sm" />
        <span className="shrink-0 text-base text-muted">{unit}</span>
      </span>
    </div>
  )
}

/** Dua tanggal dengan rentang yang sering dipakai. */
export function DateRange({ from, to, future = false, onChange }: { from: string; to: string; future?: boolean; onChange: (from: string, to: string) => void }) {
  const { today } = useData()
  const month = today.slice(0, 7)
  const months = (first: string, last: string): [string, string] => [monthRange(first).from, monthRange(last).to]
  const presets: [string, [string, string]][] = [
    [copy.dates.thisMonth, months(month, month)],
    [copy.dates.lastMonth, months(shiftMonth(month, -1), shiftMonth(month, -1))],
    [copy.dates.last30, [addDays(today, -29), today]],
    [copy.dates.last90, [addDays(today, -89), today]],
    ...(future ? [[copy.dates.fromToday, [today, '']] as [string, [string, string]]] : []),
  ]
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {presets.map(([label, [a, b]]) => {
          const on = from === a && to === b
          return <Chip filter key={label} active={on} onClick={() => (on ? onChange('', '') : onChange(a, b))}>{label}</Chip>
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <DateField compact optional label={copy.dates.from} value={from} max={to || undefined} onChange={(next) => onChange(next, to)} />
        <DateField compact optional label={copy.dates.to} value={to} min={from || undefined} onChange={(next) => onChange(from, next)} />
      </div>
    </>
  )
}
