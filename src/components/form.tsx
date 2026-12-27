import { ArrowLeft, Search } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import type { AppError } from '../data/api'
import { nameCase, typingName, type NameKind } from '../domain/name'
import { errorText, text } from '../text/id'
import { Chip } from './ui'

export const FIELD = 'min-h-13 w-full rounded-2xl border-2 border-line bg-surface px-4 text-lg font-semibold aria-invalid:border-danger disabled:opacity-45'

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string | null
  hint?: ReactNode
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string }) => ReactNode
}) {
  const id = useId()
  return (
    <div>
      <label className="mb-1.5 block font-bold" htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': `${id}-info` })}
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
}
export const TextField = ({ label, error, hint, ...input }: Labelled & InputProps) => (
  <Field label={label} error={error} hint={hint}>
    {(props) => <input autoComplete="off" {...input} {...props} className={FIELD} />}
  </Field>
)

interface NameProps {
  value: string
  onValue: (value: string) => void
  kind?: NameKind
}
/** AN-17: isian nama yang merapikan sendiri huruf besarnya. */
export function NameInput({ value, onValue, kind, ...input }: NameProps & Omit<InputProps, 'value' | 'onChange' | 'onBlur'>) {
  const field = useRef<HTMLInputElement>(null)
  const settled = useRef(value)
  const refused = useRef<string | null>(null)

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
export const NameField = ({ label, error, hint, ...input }: Labelled & Parameters<typeof NameInput>[0]) => (
  <Field label={label} error={error} hint={hint}>
    {(props) => <NameInput {...input} {...props} className={FIELD} />}
  </Field>
)

/** Pilihan ganda yang bisa ditambah sendiri. */
export function TagField({
  label,
  addLabel,
  options,
  value,
  onChange,
}: {
  label: string
  addLabel: string
  options: string[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  const [typed, setTyped] = useState('')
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
      </div>
      <div className="mt-2 flex gap-2">
        {/* Yang sudah diketik ikut masuk walaupun tombolnya tidak ditekan. */}
        <input
          aria-label={addLabel}
          placeholder={addLabel}
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            add()
          }}
          className={`${FIELD} min-w-0 flex-1`}
        />
        <button type="button" onClick={add} className="min-h-11 shrink-0 rounded-2xl px-4 font-bold text-primary">
          {text.helpers.include}
        </button>
      </div>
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
        className="relative h-9 w-16 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-success peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-primary after:absolute after:top-1 after:left-1 after:size-7 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:after:translate-x-7"
      />
    </label>
  )
}

export const ErrorNote = ({ error, className = '' }: { error: AppError | null; className?: string }) => (
  <div role="alert" className={error ? className : ''}>
    {error && <p className="rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{errorText(error.code)}</p>}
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
    className={`-ml-2 inline-flex size-12 shrink-0 items-center justify-center rounded-full hover:bg-line/60 ${className}`}
  >
    <ArrowLeft size={28} strokeWidth={3} aria-hidden="true" />
  </button>
)

/** Rangka layar isian: judul di atas, tombol simpan selalu terlihat di bawah. */
export const FormPage = ({ title, fallback, children }: { title: string; fallback: string; children: ReactNode }) => (
  <div className="mx-auto max-w-xl px-4 pt-[env(safe-area-inset-top)] pb-8 lg:pt-6">
    <header className="flex items-center gap-2 py-3">
      <BackButton fallback={fallback} />
      <h1 className="text-2xl leading-tight lg:text-3xl">{title}</h1>
    </header>
    {children}
  </div>
)

export const SaveBar = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-4 mt-6 bg-canvas px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{children}</div>
)

/** Tombol di dalam lembar yang tetap terlihat walaupun isinya panjang. */
export const SheetBar = ({ error, children }: { error: AppError | null; children: ReactNode }) => (
  <div className="sticky -bottom-px -mx-6 mt-4 bg-surface px-6 pt-3">
    <ErrorNote error={error} className="mb-3" />
    <div className="grid grid-flow-col auto-cols-fr gap-3 pb-2">{children}</div>
  </div>
)

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex min-h-14 items-center gap-3 rounded-2xl border-2 border-line bg-surface px-4 focus-within:border-primary">
      <Search size={24} strokeWidth={2.8} className="text-muted" aria-hidden="true" />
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
