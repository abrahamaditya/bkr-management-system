import { ArrowLeft, Check, Pencil, Plus, Search } from 'lucide-react'
import { createContext, use, useCallback, useEffect, useEffectEvent, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useBlocker, useLocation, useNavigate } from 'react-router'
import { TINTS, type Tint } from '../config/menu'
import type { AppError } from '../data/api'
import { nameCase, typingName, type NameKind } from '../domain/name'
import { errorText } from '../lib/connection'
import { text } from '../text/id'
import { Felt, type FeltName } from './Felt'
import { Frame, TITLE } from './Frame'
import { Button, Chip, Dismiss, QUIET, ROUND, Sheet } from './ui'

export const FIELD = 'min-h-13 w-full rounded-[1.25rem] border-2 border-outline bg-field px-4 text-lg font-semibold aria-invalid:border-danger disabled:opacity-45'

export function Field({
  label,
  error,
  hint,
  must = false,
  children,
}: {
  label: string
  error?: string | null
  hint?: ReactNode
  /** Diberi tulisan Wajib. Dipakai di form yang sebagian besar isiannya boleh kosong. */
  must?: boolean
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-required'?: boolean; 'aria-describedby': string }) => ReactNode
}) {
  const id = useId()
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label className="font-bold" htmlFor={id}>
          {label}
        </label>
        {must && <span aria-hidden="true" className="text-[0.95rem] text-muted">{text.must}</span>}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-required': must || undefined, 'aria-describedby': `${id}-info` })}
      <div id={`${id}-info`} className="mt-1.5 empty:hidden">
        {error ? <p className="font-bold text-danger">{error}</p> : hint}
      </div>
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement>
interface Labelled {
  label: string
  error?: string | null
  hint?: ReactNode
  must?: boolean
}
/** Setiap isian yang diketik punya hint di dalamnya. */
interface Hinted {
  placeholder: string
}
export function TextField({ label, error, hint, must, ...input }: Labelled & InputProps & Hinted) {
  const enterKeyHint = useEnterHint()
  return (
    <Field label={label} error={error} hint={hint} must={must}>
      {(props) => <input autoComplete="off" enterKeyHint={enterKeyHint} {...input} {...props} className={FIELD} />}
    </Field>
  )
}
/** Nomor yang panjangnya tidak wajar diberi tahu setelah selesai diketik, tetapi tetap bisa disimpan. */
export function PhoneField({ value, onValue }: { value: string | null; onValue: (value: string | null) => void }) {
  const [typing, setTyping] = useState(false)
  const digits = (value ?? '').replace(/^62/, '0').length
  return (
    <TextField
      label={text.profile.mobile}
      placeholder={text.examples.mobile}
      inputMode="numeric"
      value={value ?? ''}
      onFocus={() => setTyping(true)}
      // Waktu yang ditekan tombol Simpan, keterangannya tidak dimunculkan supaya tombolnya tidak bergeser.
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof HTMLButtonElement && event.relatedTarget.type === 'submit')) setTyping(false)
      }}
      onChange={(event) => onValue(event.target.value.replace(/\D/g, '') || null)}
      hint={!typing && digits > 0 && (digits < 10 || digits > 13) && <p className="font-semibold text-warn">{text.phoneLength}</p>}
    />
  )
}

interface NameProps extends Hinted {
  value: string
  onValue: (value: string) => void
  kind?: NameKind
}
/** AN-17: isian nama yang merapikan sendiri huruf besarnya. */
export function NameInput({ value, onValue, kind, ...input }: NameProps & Omit<InputProps, 'value' | 'onChange' | 'onBlur' | 'placeholder'>) {
  const field = useRef<HTMLInputElement>(null)
  const settled = useRef(value)
  const refused = useRef<string | null>(null)
  const enterKeyHint = useEnterHint()

  function settle() {
    // Nama lama yang tidak disentuh dibiarkan. Begitu juga tulisan yang dikembalikan kakak setelah dirapikan.
    if (value === settled.current || value === refused.current) return
    settled.current = nameCase(value, kind)
    if (settled.current === value) return
    refused.current = value
    onValue(settled.current)
  }
  // Tombol Enter dan tombol Simpan di iPhone mengirim formulir tanpa memindahkan kursor dari isian ini.
  const beforeSubmit = useEffectEvent(() => flushSync(settle))
  useEffect(() => {
    const form = field.current?.form
    const listener = () => beforeSubmit()
    form?.addEventListener('submit', listener, true)
    return () => form?.removeEventListener('submit', listener, true)
  }, [])

  return (
    <input
      autoComplete="off"
      autoCapitalize="words"
      enterKeyHint={enterKeyHint}
      {...input}
      ref={field}
      value={value}
      onChange={({ target, nativeEvent }) => {
        // Keyboard Android mengatur huruf besarnya sendiri. Mengubah kata yang sedang disusunnya bisa membuat huruf dobel.
        const composing = (nativeEvent as InputEvent).isComposing
        onValue(composing || target.selectionStart !== target.value.length ? target.value : typingName(target.value))
      }}
      onBlur={settle}
    />
  )
}
export const NameField = ({ label, error, hint, must, ...input }: Labelled & Parameters<typeof NameInput>[0]) => (
  <Field label={label} error={error} hint={hint} must={must}>
    {(props) => <NameInput {...input} {...props} className={FIELD} />}
  </Field>
)

/** Pilihan ganda. Yang belum ada di pilihannya ditulis lewat tombol di ujung, jadi kotak isiannya tidak selalu terlihat. */
export function TagField({
  label,
  addLabel,
  example,
  options,
  value,
  onChange,
}: {
  label: string
  addLabel: string
  example: string
  options: string[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  const [typed, setTyped] = useState('')
  const [adding, setAdding] = useState(false)
  const all = [...options, ...value.filter((item) => !options.includes(item))]
  const add = () => {
    const name = nameCase(typed, 'hal')
    setTyped('')
    if (!name) return
    const known = all.find((item) => item.toLowerCase() === name.toLowerCase()) ?? name
    if (!value.includes(known)) onChange([...value, known])
  }
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 font-bold">{label}</p>
      <div className="flex flex-wrap gap-2">
        {all.map((item) => {
          const active = value.includes(item)
          return (
            <Chip key={item} active={active} onClick={() => onChange(active ? value.filter((other) => other !== item) : [...value, item])}>
              {item}
            </Chip>
          )
        })}
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-3xl border-2 border-dashed border-outline px-4 font-bold text-ink hover:bg-canvas">
            <Plus size={18} strokeWidth={3} aria-hidden="true" />
            {addLabel}
          </button>
        )}
      </div>
      {adding && <div className="mt-2 flex gap-2">
        {/* Yang sudah diketik ikut masuk begitu isiannya ditinggalkan. Barisnya tetap ada, supaya tombol Simpan tidak bergeser selagi ditekan. */}
        <input
          autoFocus
          aria-label={addLabel}
          placeholder={example}
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            add()
            setAdding(false)
          }}
          className={`${FIELD} min-w-0 flex-1`}
        />
        <button type="button" onClick={() => setAdding(false)} className="min-h-11 shrink-0 rounded-2xl px-4 font-bold text-primary">
          {text.helpers.include}
        </button>
      </div>}
    </div>
  )
}

export function Toggle({ label, body, checked, onChange }: { label: string; body?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-4">
      <span className="flex-1">
        <span className="block font-bold">{label}</span>
        {body && <span className="block text-[0.95rem] leading-snug text-muted">{body}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-9 w-16 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-success peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-primary after:absolute after:top-1 after:left-1 after:size-7 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-7"
      />
    </label>
  )
}

export const ErrorNote = ({ error, className = '' }: { error: AppError | null; className?: string }) => (
  <div role="alert" className={error ? className : ''}>
    {error && <p className="rounded-3xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{errorText(error.code)}</p>}
  </div>
)

/** Kembali ke layar sebelumnya, atau ke `fallback` kalau halaman ini dibuka langsung dari tautan. */
export function useBack(fallback: string) {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => void (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1))
}

export const BackButton = ({ fallback, className = '' }: { fallback: string; className?: string }) => (
  <button
    type="button"
    aria-label={text.back}
    onClick={useBack(fallback)}
    className={`mr-1 ${ROUND} ${className}`}
  >
    <ArrowLeft size={24} strokeWidth={3} aria-hidden="true" />
  </button>
)

/** Kepala halaman turunan, untuk head di Frame: tombol kembali, lalu judulnya. */
export const SubHeader = ({ title, fallback, children }: { title: string; fallback: string; children?: ReactNode }) => (
  <header className="flex min-h-13 items-center gap-2">
    <BackButton fallback={fallback} />
    <div className="min-w-0 flex-1">
      <h1 className={TITLE}>{title}</h1>
      {children}
    </div>
  </header>
)

/** Kepala halaman profil: gambarnya di tengah di HP, di kiri di laptop. */
export const ProfileHead = ({ fallback, edit, picture, name, children }: { fallback: string; edit: string | null; picture: ReactNode; name: string; children: ReactNode }) => (
  <header>
    <div className="flex min-h-13 items-center justify-between">
      <BackButton fallback={fallback} />
      {edit && (
        <Link to={edit} className={QUIET}>
          <Pencil size={18} strokeWidth={2.6} aria-hidden="true" />
          {text.edit}
        </Link>
      )}
    </div>
    <div className="-mt-9 flex flex-col items-center gap-2 text-center lg:mt-1 lg:flex-row lg:gap-6 lg:text-left">
      {picture}
      <div className="min-w-0 max-w-full leading-snug text-muted">
        <h1 className={`text-ink ${TITLE}`}>{name}</h1>
        {children}
      </div>
    </div>
  </header>
)

/** Rangka layar isian: judul di atas, tombol simpan selalu terlihat di bawah. Isiannya tidak ikut selebar halaman kecuali berupa daftar. */
export const FormPage = ({ title, fallback, wide = false, children }: { title: string; fallback: string; wide?: boolean; children: ReactNode }) => (
  <Frame head={<SubHeader title={title} fallback={fallback} />}>
    <div className={wide ? '' : 'max-w-2xl'}>{children}</div>
  </Frame>
)

/** Satu bagian isian. Ikonnya diberi centang begitu semuanya terisi. */
export function Section({ title, icon, tint, done, className = '', children }: { title: string; icon: FeltName; tint: Tint; done: boolean; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`card min-w-0 p-4 sm:p-6 ${className}`} style={{ background: TINTS[tint][0] }}>
      <div className="mb-4 flex items-center gap-3">
        <span className="relative -my-1 shrink-0">
          <Felt name={icon} />
          {done && (
            <span className="absolute -right-1 -bottom-0.5 inline-flex size-6.5 animate-pop items-center justify-center rounded-full bg-success text-on-face">
              <Check size={17} strokeWidth={4} aria-hidden="true" />
            </span>
          )}
        </span>
        <h2 className="text-xl leading-tight">{title}</h2>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  )
}

type Leave = (go: () => void) => void
const EntryContext = createContext<Leave | null>(null)
/** Untuk tombol di dalam EntryForm yang memang meninggalkan isiannya, misalnya setelah datanya dihapus. */
export const useLeave = (): Leave => use(EntryContext) ?? ((go) => go())
/** Tulisan tombol Enter di keyboard HP. */
export const useEnterHint = () => (use(EntryContext) ? ('next' as const) : undefined)

const STOPS = 'input:not([type="checkbox"], [type="radio"]), textarea, button[aria-haspopup]'
/** Enter pindah ke isian berikutnya. Kalau langsung menyimpan, data yang baru terisi sebagian ikut tersimpan. */
export function enterToNext(event: KeyboardEvent<HTMLFormElement>) {
  const form = event.currentTarget
  if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing || !(event.target instanceof HTMLInputElement) || !form.contains(event.target)) return
  event.preventDefault()
  const stops = [...form.querySelectorAll<HTMLElement>(STOPS)]
  const at = stops.indexOf(event.target)
  if (at >= 0) (stops[at + 1] ?? form.querySelector<HTMLElement>('[type="submit"]'))?.focus()
}

/** Apakah isiannya berbeda dari semula. except: kolom yang tidak dihitung. */
export const changedFrom = <T extends object>(before: T, now: T, except?: keyof T) =>
  (Object.keys(now) as (keyof T)[]).some((key) => key !== except && JSON.stringify(now[key] ?? null) !== JSON.stringify(before[key] ?? null))

export const UnsavedSheet = ({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) => (
  <Sheet title={text.unsaved.title} onClose={onStay}>
    <p className="mt-2 text-lg text-muted">{text.unsaved.body}</p>
    <div className="mt-6 grid gap-3">
      <Button tone="danger" onClick={onLeave}>{text.unsaved.leave}</Button>
      <Dismiss onClick={onStay}>{text.unsaved.stay}</Dismiss>
    </div>
  </Sheet>
)

/** Menahan perpindahan halaman selama ada yang belum disimpan. Pertanyaannya ditaruh di halaman, dan setelah tersimpan pindahnya lewat leave. */
export function useGuard(unsaved: boolean): { leave: Leave; question: ReactNode } {
  const free = useRef(false)
  const leave = useCallback<Leave>((go) => {
    free.current = true
    go()
  }, [])
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsaved && !free.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!unsaved) return
    const ask = (event: BeforeUnloadEvent) => {
      if (!free.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unsaved])
  return {
    leave,
    question: blocker.state === 'blocked' && <UnsavedSheet onLeave={() => blocker.proceed()} onStay={() => blocker.reset()} />,
  }
}

/** Tombol simpan selebar layar di HP. Di laptop cukup di kanan, sejajar tepi isiannya. */
export const SAVE_SIZE = 'w-full sm:ml-auto sm:flex sm:w-64'

/**
 * Formulir satu halaman. Kalau ada yang salah, layar pindah ke isian pertama yang salah.
 * unsaved: ada isian yang belum disimpan, jadi keluar dari halaman ini ditanyakan dulu.
 */
export function EntryForm({ unsaved, invalid, saving, unchanged = false, error, label = text.save, savingLabel = text.saving, tone, note, onCheck, onSave, children }: {
  unsaved: boolean
  invalid: boolean
  saving: boolean
  /** Belum ada yang diubah, jadi belum ada yang bisa disimpan. */
  unchanged?: boolean
  error: AppError | null
  label?: string
  savingLabel?: string
  tone?: 'primary' | 'success'
  /** Di atas tombol Simpan, jadi selalu terlihat. */
  note?: ReactNode
  /** Mulai menampilkan yang salah. */
  onCheck: () => void
  /** Berpindah halaman setelah tersimpan lewat leave, supaya tidak ditanya lagi. */
  onSave: (leave: Leave) => void
  children: ReactNode
}) {
  const form = useRef<HTMLFormElement>(null)
  const { leave, question } = useGuard(unsaved)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    flushSync(onCheck)
    if (!invalid) return onSave(leave)
    const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-wrong]')
    wrong?.focus({ preventScroll: true })
    wrong?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }

  return (
    <EntryContext value={leave}>
      <form ref={form} noValidate onSubmit={submit} onKeyDown={enterToNext}>
        {children}
        <SaveBar>
          <ErrorNote error={error} className="mb-3" />
          {note && <p role="status" className="mb-3 rounded-3xl bg-warn-soft px-4 py-3 leading-snug font-bold text-warn">{note}</p>}
          <Button type="submit" tone={tone} disabled={saving || unchanged} className={SAVE_SIZE}>
            {saving ? savingLabel : label}
          </Button>
        </SaveBar>
      </form>
      {question}
    </EntryContext>
  )
}

export const SaveBar = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-4 mt-6 bg-sheet/90 px-4 pt-3 backdrop-blur-md pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{children}</div>
)

/** Tombol di dalam lembar yang tetap terlihat walaupun isinya panjang. note: yang sudah dipilih dari daftar di atasnya. */
export const SheetBar = ({ error, note, children }: { error: AppError | null; note?: ReactNode; children: ReactNode }) => (
  <div className="sheet-bar sticky -bottom-px z-1 -mx-6 mt-4 bg-surface px-6 pt-3 pointer-fine:-mr-2.5 pointer-fine:pr-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
    <ErrorNote error={error} className="mb-3" />
    {note && <p role="status" className="mb-3 max-h-24 overflow-y-auto text-[0.95rem] leading-snug">{note}</p>}
    <div className="grid grid-flow-col auto-cols-fr gap-3">{children}</div>
  </div>
)

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex min-h-13 items-center gap-3 rounded-[1.25rem] border-2 border-outline bg-field px-4 focus-within:border-primary">
      <Search size={22} strokeWidth={2.8} className="text-muted" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-lg font-bold outline-none placeholder:font-semibold placeholder:text-muted"
      />
    </label>
  )
}
