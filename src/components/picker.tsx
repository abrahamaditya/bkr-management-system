// Pengganti dropdown, kalender, dan jam bawaan browser.
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Search, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { toBirthDate } from '../domain/account'
import { addDays, monthGrid, shiftMonth } from '../domain/calendar'
import { useData } from '../data/provider'
import { dotted, formatLongDate } from '../domain/time'
import { text } from '../text/id'
import { Field, FIELD, useEnterHint } from './form'
import { CalledName, Highlight, Searched } from './Highlight'

const copy = text.picker
const GAP = 8

/** Panel pilihan. Di laptop menempel ke tombolnya, di HP naik dari bawah layar. */
export function Panel({ anchor, title, onClose, className = '', children }: { anchor: HTMLElement; title: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal?.()
    if (!window.matchMedia?.('(min-width: 40rem)').matches) return
    const box = anchor.getBoundingClientRect()
    const { offsetHeight: height, offsetWidth } = dialog
    const width = Math.max(offsetWidth, box.width)
    const below = window.innerHeight - box.bottom - GAP
    const above = below < height && box.top > below
    dialog.style.minWidth = `${box.width}px`
    dialog.style.maxHeight = `${Math.max(above ? box.top : below, 200) - GAP * 2}px`
    dialog.style.left = `${Math.max(GAP, Math.min(box.left, window.innerWidth - width - GAP))}px`
    if (above) dialog.style.bottom = `${window.innerHeight - box.top + GAP}px`
    else dialog.style.top = `${box.bottom + GAP}px`
    // Kalau halamannya bergeser, panelnya tidak lagi menempel di tombolnya.
    const leave = (event: Event) => {
      if (event.type === 'resize' || !dialog.contains(event.target as Node)) close.current()
    }
    window.addEventListener('resize', leave)
    document.addEventListener('scroll', leave, true)
    return () => {
      window.removeEventListener('resize', leave)
      document.removeEventListener('scroll', leave, true)
    }
  }, [anchor])
  useEffect(() => () => anchor.focus({ preventScroll: true }), [anchor])
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`panel max-sm:animate-rise ${className}`}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center justify-between pt-4 pr-3 pl-6 sm:hidden">
          <h2 className="text-xl leading-tight">{title}</h2>
          <button type="button" aria-label={text.close} onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-line/60">
            <X size={24} strokeWidth={3} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

export interface Option {
  value: string
  label: string
  hint?: string
  /** Nama panggilan. Ikut dicari, dan ditulis dengan "Kak". */
  called?: string | null
  group?: string
}
/** Mulai sebanyak ini, daftarnya bisa dicari. */
const SEARCH_FROM = 9

/** Daftar pilihan yang bisa dijalankan dengan keyboard, dan bisa dicari kalau panjang. */
export function OptionList({ label, options, selected, multiple = false, onPick }: { label: string; options: Option[]; selected: string[]; multiple?: boolean; onPick: (value: string) => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((option) => selected.includes(option.value))))
  const list = useRef<HTMLUListElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const searchable = options.length >= SEARCH_FROM
  const needle = query.trim().toLowerCase()
  const shown = needle ? options.filter((option) => `${option.label} ${option.called ?? ''} ${option.hint ?? ''}`.toLowerCase().includes(needle)) : options

  useEffect(() => {
    // Di HP kolom cari tidak langsung dipilih, supaya keyboard tidak menutupi pilihannya.
    const typing = searchable && window.matchMedia?.('(pointer: fine)').matches
    ;(typing ? input.current : list.current)?.focus({ preventScroll: true })
  }, [searchable])
  useEffect(() => {
    list.current?.querySelector('[data-active]')?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  const onKeyDown = (event: KeyboardEvent) => {
    const last = shown.length - 1
    const target = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last, PageDown: Math.min(active + 8, last), PageUp: Math.max(active - 8, 0) }[event.key]
    const inInput = event.target === input.current
    if (target !== undefined && !(inInput && (event.key === 'Home' || event.key === 'End'))) {
      event.preventDefault()
      setActive(target)
    } else if (event.key === 'Enter' || (event.key === ' ' && !inInput)) {
      event.preventDefault()
      if (shown[active]) onPick(shown[active].value)
    } else if (!inInput && event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + event.key.toLowerCase(), at: now }
      const found = shown.findIndex((option) => option.label.toLowerCase().startsWith(typed.current.text))
      if (found >= 0) setActive(found)
    }
  }
  const activeId = shown[active] && `${id}-${active}`
  return (
    // Tombol panah di kolom cari juga menggerakkan pilihan.
    <div onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col">
      {searchable && (
        <label className="m-3 mb-1 flex min-h-12 shrink-0 items-center gap-2.5 rounded-[1.25rem] border-2 border-outline bg-field px-4 focus-within:border-primary max-sm:mx-5">
          <Search size={20} strokeWidth={2.8} className="text-muted" aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label={copy.search(label)}
            placeholder={copy.search(label)}
            aria-controls={id}
            aria-activedescendant={activeId}
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            className="min-w-0 flex-1 bg-transparent text-base font-bold outline-none placeholder:font-semibold placeholder:text-muted"
          />
        </label>
      )}
      <ul ref={list} id={id} role="listbox" tabIndex={0} aria-label={label} aria-multiselectable={multiple || undefined} aria-activedescendant={activeId} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 outline-none max-sm:px-4 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Searched query={query}>{shown.map((option, i) => {
          const on = selected.includes(option.value)
          return [
            option.group && option.group !== shown[i - 1]?.group && (
              <li key={`${option.group} judul`} role="presentation" className="px-3 pt-3 pb-1 text-sm font-bold text-muted">{option.group}</li>
            ),
            <li
              key={option.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={on}
              data-active={i === active || undefined}
              onPointerMove={(event) => event.pointerType === 'mouse' && active !== i && setActive(i)}
              onClick={() => onPick(option.value)}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 leading-tight font-bold data-active:bg-canvas ${on ? 'text-primary' : ''}`}
            >
              {multiple && <Box on={on} />}
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-tight"><Highlight>{option.label}</Highlight></span>
                {option.called && <span className="block text-sm text-muted"><CalledName>{option.called}</CalledName></span>}
                {option.hint && <span className="block text-sm text-muted"><Highlight>{option.hint}</Highlight></span>}
              </span>
              {!multiple && on && <Check size={22} strokeWidth={3.4} aria-hidden="true" className="shrink-0" />}
            </li>,
          ]
        })}</Searched>
        {shown.length === 0 && <li role="presentation" className="px-3 py-6 text-center font-bold text-muted">{copy.nothing(query)}</li>}
      </ul>
    </div>
  )
}

export const Box = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" className={`inline-flex size-6 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-primary bg-primary text-on-face' : 'border-outline bg-surface'}`}>
    {on && <Check size={16} strokeWidth={4} />}
  </span>
)

const LOOKS = {
  field: `${FIELD} flex items-center gap-2 py-1 max-[379px]:px-3 max-[379px]:text-base text-left leading-tight aria-expanded:border-primary`,
  pill: 'inline-flex min-h-11 max-w-full items-center gap-2 rounded-[1.25rem] border-2 border-outline bg-field py-1 pr-3 pl-4 text-left leading-tight font-bold aria-expanded:border-primary',
  text: 'inline-flex min-h-11 max-w-full items-center gap-1 text-left leading-tight font-bold text-muted aria-expanded:text-primary',
}

interface FieldProps {
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}
interface TriggerProps extends FieldProps {
  label: string
  /** field: selebar kolom isian. pill: kecil, untuk dipasang di samping judul. */
  look?: keyof typeof LOOKS
  className?: string
}

export function Select({ label, options, value, onChange, placeholder, look = 'field', className = '', ...field }: TriggerProps & { options: Option[]; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const chosen = options.find((option) => option.value === value)
  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        {...field}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          setOpen(true)
        }}
        className={`${LOOKS[look]} ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${chosen ? '' : 'font-normal text-muted'}`}>{chosen?.label ?? placeholder ?? copy.choose}</span>
        <ChevronDown size={20} strokeWidth={3} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <Panel anchor={button.current!} title={label} onClose={() => setOpen(false)}>
          <OptionList
            label={label}
            options={options}
            selected={[value]}
            onPick={(picked) => {
              setOpen(false)
              if (picked !== value) onChange(picked)
            }}
          />
        </Panel>
      )}
    </>
  )
}

/** Beberapa pilihan sekaligus. Dipakai filter yang pilihannya terlalu banyak untuk dijajarkan. */
export function MultiSelect({ label, options, value, onChange, placeholder }: { label: string; options: Option[]; value: string[]; onChange: (value: string[]) => void; placeholder: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const names = options.filter((option) => value.includes(option.value)).map((option) => option.label)
  return (
    <>
      <button ref={button} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(true)} className={`${FIELD} flex items-center gap-2 py-1 text-left leading-tight aria-expanded:border-primary`}>
        <span className={`min-w-0 flex-1 truncate ${names.length > 0 ? '' : 'font-normal text-muted'}`}>{names.join(', ') || placeholder}</span>
        <ChevronDown size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />
      </button>
      {open && (
        <Panel anchor={button.current!} title={label} onClose={() => setOpen(false)}>
          <OptionList label={label} multiple options={options} selected={value} onPick={(picked) => onChange(value.includes(picked) ? value.filter((item) => item !== picked) : [...value, picked])} />
          <div className="flex shrink-0 justify-end gap-2 border-t border-line p-2 max-sm:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            {value.length > 0 && <button type="button" onClick={() => onChange([])} className="min-h-11 rounded-xl px-4 font-bold text-muted hover:bg-canvas">{copy.none}</button>}
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-xl px-4 font-bold text-primary hover:bg-canvas">{copy.done}</button>
          </div>
        </Panel>
      )}
    </>
  )
}

/** Tombol yang bentuknya seperti kolom isian dan membuka panelnya sendiri. */
function PanelField({ label, error, hint, icon: Icon, value, placeholder, compact = false, bare = false, panel }: {
  label: string
  error?: string | null
  hint?: ReactNode
  icon: typeof CalendarDays
  value: string
  placeholder: string
  compact?: boolean
  /** Tanpa judul di atasnya, kalau namanya sudah tertulis di baris yang sama. */
  bare?: boolean
  panel: (close: () => void) => ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const trigger = (props: Partial<FieldProps>) => (
    <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}, ${value || placeholder}`} {...props} onClick={() => setOpen(true)} className={`${FIELD} max-[379px]:px-3 max-[379px]:text-base flex items-center gap-2.5 py-1 text-left leading-tight aria-expanded:border-primary ${compact ? 'px-3! text-base!' : ''} ${bare ? 'min-h-11!' : ''}`}>
      <Icon size={compact ? 18 : 22} strokeWidth={2.6} aria-hidden="true" className={`shrink-0 text-muted ${bare ? 'max-[379px]:hidden' : ''}`} />
      <span className={`min-w-0 flex-1 text-balance ${value ? '' : 'font-normal text-muted'}`}>{value || placeholder}</span>
    </button>
  )
  return (
    <>
      {bare ? trigger({}) : <Field label={label} error={error} hint={hint}>{trigger}</Field>}
      {open && <Panel anchor={button.current!} title={label} onClose={() => setOpen(false)}>{panel(() => setOpen(false))}</Panel>}
    </>
  )
}

export function DateField({ label, value, onChange, min, max, error, hint, compact, optional = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  error?: string | null
  hint?: ReactNode
  compact?: boolean
  optional?: boolean
}) {
  return (
    <PanelField
      label={label}
      error={error}
      hint={hint}
      icon={CalendarDays}
      compact={compact}
      value={value && (compact ? copy.shortDate(value) : formatLongDate(value))}
      placeholder={copy.date}
      panel={(close) => (
        <Calendar
          label={label}
          value={value}
          min={min}
          max={max}
          onPick={(date) => {
            onChange(date)
            close()
          }}
          onClear={optional && value ? () => (onChange(''), close()) : undefined}
        />
      )}
    />
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const inside = (date: string, min = '', max = '9999') => date >= min && date <= max

function Calendar({ label, value, min, max, onPick, onClear }: { label: string; value: string; min?: string; max?: string; onPick: (date: string) => void; onClear?: () => void }) {
  const { today } = useData()
  const start = value || (inside(today, min, max) ? today : (max ?? min ?? today))
  /** Tanggal yang sedang ditunjuk keyboard. */
  const [at, setAt] = useState(start)
  const [months, setMonths] = useState(false)
  const grid = useRef<HTMLTableElement>(null)
  const moved = useRef(true)
  const month = at.slice(0, 7)
  const year = Number(month.slice(0, 4))
  const inMonth = (target: string) => inside(target, min?.slice(0, 7), max?.slice(0, 7))
  /** Tanggalnya dipertahankan, atau dimundurkan ke tanggal terakhir di bulan itu. */
  const go = (target: string) => {
    const days = monthGrid(target).flat().filter((day): day is string => day !== null)
    setAt(days[Math.min(Number(at.slice(8)), days.length) - 1]!)
  }
  useEffect(() => {
    if (moved.current && !months) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    moved.current = false
  }, [at, months])
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (step === undefined && event.key !== 'PageUp' && event.key !== 'PageDown') return
    event.preventDefault()
    moved.current = true
    if (step !== undefined) setAt(addDays(at, step))
    else go(shiftMonth(month, event.key === 'PageUp' ? -1 : 1))
  }
  const arrow = 'inline-flex size-11 items-center justify-center rounded-full hover:bg-canvas disabled:opacity-30'
  const move = (by: number) => (months ? `${year + by}-${month.slice(5)}` : shiftMonth(month, by))
  const can = (by: number) => (months ? inside(String(year + by), min?.slice(0, 4), max?.slice(0, 4)) : inMonth(move(by)))
  return (
    <div className="p-3 max-sm:px-5 max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:w-84">
      <div className="flex items-center justify-between">
        <button type="button" className={arrow} aria-label={months ? copy.previousYear : copy.previousMonth} disabled={!can(-1)} onClick={() => go(move(-1))}><ChevronLeft size={24} strokeWidth={3} aria-hidden="true" /></button>
        <button type="button" aria-label={copy.pickMonth} aria-expanded={months} onClick={() => setMonths(!months)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-display text-lg font-bold hover:bg-canvas">
          <span aria-live="polite">{months ? year : `${text.months[Number(month.slice(5)) - 1]} ${year}`}</span>
          <ChevronDown size={18} strokeWidth={3.2} aria-hidden="true" className={`text-muted transition-transform ${months ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" className={arrow} aria-label={months ? copy.nextYear : copy.nextMonth} disabled={!can(1)} onClick={() => go(move(1))}><ChevronRight size={24} strokeWidth={3} aria-hidden="true" /></button>
      </div>
      {months ? (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {text.months.map((name, i) => {
            const target = `${year}-${pad(i + 1)}`
            return (
              <button
                key={name}
                type="button"
                aria-pressed={target === month}
                disabled={!inMonth(target)}
                onClick={() => {
                  go(target)
                  setMonths(false)
                }}
                className="min-h-12 rounded-xl font-bold hover:bg-canvas disabled:opacity-30 aria-pressed:bg-primary-soft aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-inset"
              >
                {name}
              </button>
            )
          })}
        </div>
      ) : (
        <table ref={grid} role="grid" aria-label={label} onKeyDown={onKeyDown} className="mt-1 w-full table-fixed border-collapse text-center">
          <thead>
            <tr>{copy.weekdays.map(([short, long], i) => <th key={long} scope="col" abbr={long} className={`h-8 text-sm font-bold ${i === 0 ? 'text-danger' : 'text-muted'}`}>{short}</th>)}</tr>
          </thead>
          <tbody>
            {monthGrid(month).map((week, i) => (
              <tr key={i}>
                {week.map((day, column) => (
                  <td key={column} role="gridcell" aria-selected={day === value} className="p-0.5">
                    {day && (
                      <button
                        type="button"
                        aria-label={formatLongDate(day)}
                        aria-current={day === today ? 'date' : undefined}
                        tabIndex={day === at ? 0 : -1}
                        disabled={!inside(day, min, max)}
                        onClick={() => onPick(day)}
                        className={`mx-auto flex size-10 items-center justify-center rounded-full text-lg font-bold tabular-nums disabled:opacity-30 ${
                          day === value ? 'bg-primary-soft text-primary ring-2 ring-primary ring-inset' : `hover:bg-canvas ${day === today ? 'bg-track' : ''} ${column === 0 ? 'text-danger' : ''}`
                        }`}
                      >
                        {Number(day.slice(8))}
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-1 flex justify-between empty:hidden">
        {inside(today, min, max) && !months && <button type="button" onClick={() => onPick(today)} className="min-h-11 rounded-xl px-3 font-bold text-primary hover:bg-canvas">{copy.today}</button>}
        {onClear && <button type="button" onClick={onClear} className="ml-auto min-h-11 rounded-xl px-3 font-bold text-muted hover:bg-canvas">{copy.clear}</button>}
      </div>
    </div>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => pad(i))
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5))

export function TimeField({ label, value, onChange, error, hint, bare }: { label: string; value: string; onChange: (value: string) => void; error?: string | null; hint?: ReactNode; bare?: boolean }) {
  return (
    <PanelField
      label={label}
      error={error}
      hint={hint}
      icon={Clock3}
      bare={bare}
      compact={bare}
      value={value && dotted(value)}
      placeholder={copy.time}
      panel={(close) => <Clock value={value} onChange={onChange} onDone={close} />}
    />
  )
}

function Clock({ value, onChange, onDone }: { value: string; onChange: (value: string) => void; onDone: () => void }) {
  const [hour = '', minute = ''] = value.split(':')
  // Jam dari data lama bisa saja tidak kelipatan 5 menit.
  const minutes = minute && !MINUTES.includes(minute) ? [...MINUTES, minute].sort() : MINUTES
  const cell = 'min-h-11 rounded-xl text-lg font-bold tabular-nums hover:bg-canvas aria-pressed:bg-primary-soft aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-inset'
  return (
    <div className="p-4 max-sm:px-5 max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:w-84">
      <p aria-live="polite" className="mb-2 text-center font-display text-3xl font-bold tabular-nums">{dotted(value || '--:--')}</p>
      {([[copy.hour, HOURS, hour, (item: string) => onChange(`${item}:${minute || '00'}`)], [copy.minute, minutes, minute, (item: string) => onChange(`${hour || '09'}:${item}`)]] as const).map(([name, items, chosen, pick]) => (
        <div key={name} role="group" aria-label={name} className="mt-2">
          <p className="mb-1 text-sm font-bold text-muted">{name}</p>
          <div className="grid grid-cols-6 gap-1">
            {items.map((item) => <button key={item} type="button" aria-pressed={item === chosen} aria-label={`${name} ${item}`} onClick={() => pick(item)} className={cell}>{item}</button>)}
          </div>
        </div>
      ))}
      <button type="button" onClick={onDone} className="mt-2 min-h-11 w-full rounded-xl font-bold text-primary hover:bg-canvas">{copy.done}</button>
    </div>
  )
}

export interface DateParts {
  day: string
  month: string
  year: string
}
export const toParts = (date: string | null): DateParts => {
  const [year = '', month = '', day = ''] = (date ?? '').split('-')
  return { year, month: month && String(Number(month)), day: day && String(Number(day)) }
}

/** Tanggal lahir lebih cepat diketik daripada dicari di kalender. */
export function PartsInput({ value, onChange, wrong = [], className = FIELD }: { value: DateParts; onChange: (change: Partial<DateParts>) => void; wrong?: (keyof DateParts)[]; className?: string }) {
  const copy = text.onboarding.birthDate
  const enterKeyHint = useEnterHint()
  const number = (key: 'day' | 'year', length: number, autoComplete: string) => (
    <input aria-label={copy[key]} aria-invalid={wrong.includes(key)} inputMode="numeric" enterKeyHint={enterKeyHint} autoComplete={autoComplete} maxLength={length} placeholder={copy[key]} className={`${className} px-0.5! text-center placeholder:text-[0.95rem] focus:placeholder:text-transparent`} value={value[key]} onChange={(event) => onChange({ [key]: event.target.value.replace(/\D/g, '') })} />
  )
  return (
    <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_5rem] gap-2 max-[379px]:grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] max-[379px]:gap-1.5">
      {number('day', 2, 'bday-day')}
      <Select
        label={copy.month}
        aria-invalid={wrong.includes('month')}
        placeholder={copy.month}
        options={text.months.map((name, i) => ({ value: String(i + 1), label: name }))}
        value={value.month}
        onChange={(month) => onChange({ month })}
        className={`${className} px-3! ${value.month ? '' : 'text-[0.95rem]!'}`}
      />
      {number('year', 4, 'bday-year')}
    </div>
  )
}

/** Isian tanggal lahir di formulir. Boleh kosong, tetapi tidak boleh terisi sebagian. */
export function BirthField({ label, value, min, max, outOfRange, checked, hint, note, onChange }: {
  label: string
  value: string | null
  min: string
  max: string
  outOfRange: string
  checked: boolean
  hint?: ReactNode
  /** Di kanan judulnya, misalnya umurnya, supaya tahun yang salah ketik langsung ketahuan. */
  note?: string | false | null
  onChange: (date: string | null, problem: string | null) => void
}) {
  const id = useId()
  const [parts, setParts] = useState(() => toParts(value))
  const read = ({ day, month, year }: DateParts): [string | null, string | null] => {
    if (!day && !month && !year) return [null, null]
    if (!day || !month || year.length !== 4) return [null, text.onboarding.birthDate.missing]
    const date = toBirthDate(day, month, year)
    if (!date) return [null, text.onboarding.birthDate.impossible]
    return [date, inside(date, min, max) ? null : outOfRange]
  }
  const problem = read(parts)[1]
  // Selama masih diketik, yang belum lengkap tidak langsung disalahkan.
  const error = problem && (checked || problem !== text.onboarding.birthDate.missing) ? problem : null
  return (
    <div role="group" aria-labelledby={id} aria-describedby={`${id}-info`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p id={id} className="font-bold">{label}</p>
        {!problem && note && <p aria-live="polite" className="text-[0.95rem] text-muted">{note}</p>}
      </div>
      <PartsInput
        value={parts}
        wrong={!error ? [] : error === text.onboarding.birthDate.missing ? (['day', 'month', 'year'] as const).filter((key) => (key === 'year' ? parts.year.length !== 4 : !parts[key])) : ['day', 'month', 'year']}
        onChange={(change) => {
          const next = { ...parts, ...change }
          setParts(next)
          onChange(...read(next))
        }}
      />
      <div id={`${id}-info`} className="mt-1.5 empty:hidden">{error ? <p className="font-bold text-danger">{error}</p> : hint}</div>
    </div>
  )
}
