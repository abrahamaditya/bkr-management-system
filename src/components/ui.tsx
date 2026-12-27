import { Plus, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TINTS, type Tint } from '../config/menu'
import { usesRealCopy, usesSampleData } from '../lib/supabase'
import { text } from '../text/id'

const KEYS = {
  primary: { '--key-face': 'var(--primary)', '--key-edge': 'var(--primary-edge)' },
  danger: { '--key-face': 'var(--danger)', '--key-edge': 'var(--danger-edge)' },
  success: { '--key-face': 'var(--success)', '--key-edge': 'var(--success-edge)' },
  plain: { '--key-face': 'var(--surface)', '--key-edge': 'var(--edge)', '--key-text': 'var(--ink)' },
} as const

export const keyStyle = (tone: keyof typeof KEYS) => KEYS[tone] as CSSProperties

export function Button({
  tone = 'primary',
  className = '',
  style,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof KEYS }) {
  const outline = tone === 'plain' ? 'ring-2 ring-inset ring-line' : ''
  return <button type="button" {...props} className={`key ${outline} ${className}`} style={{ ...keyStyle(tone), ...style }} />
}

/** Tombol tambah di kepala halaman. Di HP hanya tandanya yang tampil. */
export const AddLink = ({ to, label }: { to: string; label: string }) => (
  <Link to={to} aria-label={label} className="key size-12 shrink-0 p-0 sm:w-auto sm:px-5" style={keyStyle('primary')}>
    <Plus size={24} strokeWidth={3.4} aria-hidden="true" />
    <span className="hidden sm:inline">{label}</span>
  </Link>
)

const AVATAR = Object.values(TINTS)

export function Avatar({ id, name, size = 48 }: { id: string; name: string; size?: number }) {
  const hash = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const [background, color] = AVATAR[hash % AVATAR.length]!
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold"
      style={{ width: size, height: size, background, color, fontSize: size * 0.4 }}
    >
      {initials}
    </span>
  )
}

export const TintedIcon = ({ icon: Icon, tint, size = 44 }: { icon: LucideIcon; tint: Tint; size?: number }) => (
  <span
    aria-hidden="true"
    className="inline-flex shrink-0 items-center justify-center rounded-2xl"
    style={{ width: size, height: size, background: TINTS[tint][0], color: TINTS[tint][1] }}
  >
    <Icon size={size * 0.54} strokeWidth={2.6} />
  </span>
)

export const CountBadge = ({ count, className = '' }: { count: number; className?: string }) =>
  count > 0 && (
    <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-extrabold text-on-face ${className}`}>{count}</span>
  )

export function Chip({ active, wrap = false, label, onClick, children }: { active: boolean; wrap?: boolean; label?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`min-h-11 shrink-0 rounded-3xl border-2 font-bold transition-colors ${wrap ? 'px-2 py-1.5 leading-tight text-balance' : 'px-4 whitespace-nowrap'} ${
        active ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-muted'
      }`}
    >
      {children}
    </button>
  )
}

export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // Pilihan yang sedang aktif bisa berada di luar layar HP saat pertama dibuka. Kalau sudah terlihat, barisnya tidak digeser.
  useEffect(() => {
    const row = ref.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!row || !chip) return
    const left = chip.offsetLeft - row.offsetLeft
    if (left + chip.offsetWidth > row.clientWidth) row.scrollLeft = left - (row.clientWidth - chip.offsetWidth) / 2
  }, [])
  return (
    <div ref={ref} role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:flex-wrap">
      {children}
    </div>
  )
}

/** Pilihan daftar yang jumlahnya lebih dulu dibaca daripada namanya. */
export function CountTabs({ label, items }: { label: string; items: { title: string; count: number | undefined; active: boolean; onClick: () => void }[] }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:flex">
      {items.map(({ title, count, active, onClick }) => (
        <button
          key={title}
          type="button"
          aria-pressed={active}
          aria-label={count === undefined ? title : `${title} (${count})`}
          onClick={onClick}
          className={`flex flex-col items-center rounded-2xl border-2 px-2 py-2 text-center transition-colors sm:flex-row sm:gap-2.5 sm:px-4 ${
            active ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-muted'
          }`}
        >
          <span className="font-display text-2xl leading-tight font-bold tabular-nums">{count?.toLocaleString('id-ID') ?? '...'}</span>
          <span className="text-sm leading-tight font-bold text-balance sm:text-base">{title}</span>
        </button>
      ))}
    </div>
  )
}

/** side: di laptop menempel di kanan dan setinggi layar, untuk isi yang panjang. Isinya mengatur gulirannya sendiri. */
export function Sheet({ title, side = false, onClose, children }: { title: string; side?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal?.()
    // Tanpa ini fokusnya masuk ke kolom isian pertama, dan keyboard HP langsung menutupi isinya.
    heading.current?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`m-0 mt-auto w-full max-w-none rounded-t-[2rem] bg-surface p-0 text-ink backdrop:bg-shade/60 ${
        side ? 'animate-rise sm:mt-0 sm:ml-auto sm:h-dvh sm:max-h-none sm:max-w-lg sm:animate-slide sm:rounded-none sm:rounded-l-[2rem]' : 'animate-rise sm:m-auto sm:max-w-md sm:rounded-[2rem]'
      }`}
    >
      <div className={`p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] ${side ? 'flex max-h-[88dvh] flex-col sm:h-full sm:max-h-none' : ''}`}>
        <div className="flex items-start gap-2">
          <h2 ref={heading} tabIndex={-1} className="flex-1 text-2xl leading-tight outline-none">{title}</h2>
          {side && (
            <button type="button" aria-label={text.close} onClick={onClose} className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas">
              <X size={24} strokeWidth={3} aria-hidden="true" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Satu garis tipis di atas semua layar, hanya di server percobaan. */
export const DemoNote = () => usesSampleData && <p className="bg-sun px-3 py-0.5 text-center text-sm font-bold text-shade">{usesRealCopy ? text.copy : text.demo}</p>

/** Nama periode seperti 2026-27 tidak boleh terpotong di ujung baris. */
export const KeepPeriod = ({ children }: { children: string }) =>
  children.split(/(\d{4}-\d{2})/).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part))
