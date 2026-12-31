import { Plus, X } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TINTS } from '../config/menu'
import { usesRealCopy, usesSampleData } from '../lib/supabase'
import { text } from '../text/id'

const KEYS = {
  primary: { '--key-face': 'var(--primary-face)', '--key-edge': 'var(--primary-edge)', '--key-text': 'var(--on-primary)' },
  danger: { '--key-face': 'var(--danger)', '--key-edge': 'var(--danger-edge)' },
  success: { '--key-face': 'var(--success)', '--key-edge': 'var(--success-edge)' },
  plain: { '--key-face': 'var(--field)', '--key-edge': 'var(--outline)', '--key-line': 'var(--outline)', '--key-text': 'var(--ink)' },
} as const

export const keyStyle = (tone: keyof typeof KEYS) => KEYS[tone] as CSSProperties

export function Button({
  tone = 'primary',
  className = '',
  style,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof KEYS }) {
  return <button type="button" {...props} className={`key ${className}`} style={{ ...keyStyle(tone), ...style }} />
}

/** Batal, Tutup, dan jawaban "tidak": menutup dialog tanpa mengubah apa pun. */
export const Dismiss = ({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...props} className={`key-bare ${className}`} />

/** Tombol kecil untuk hal yang bukan tindakan utama halaman itu. */
export const QUIET = 'key-small'
/** Kembali, dan panah untuk berpindah bulan. */
export const ROUND = 'inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-outline bg-field text-ink hover:bg-canvas disabled:opacity-40'

/**
 * Pilihan rata, misalnya tanggal, ibadah, atau jawaban. Selalu putih dan bergaris tepi, juga yang terpilih:
 * latar berwarna hanya untuk isi halaman, supaya keduanya tidak tertukar.
 */
export const choiceLook = (active: boolean) => `border-2 bg-field transition-colors ${active ? 'border-primary text-primary ring-1 ring-primary' : 'border-outline text-ink hover:bg-canvas'}`
export const filterLook = (active: boolean) => `border-2 bg-field transition-colors ${active ? 'border-filter text-filter ring-1 ring-filter' : 'border-outline text-ink hover:bg-canvas'}`

export const TRACK = 'bg-track p-1.5'
export const tabLook = (active: boolean) => `font-bold transition-colors ${active ? 'bg-raised text-ink shadow-[0_1px_4px_rgb(20_22_70/0.22)]' : 'text-muted hover:text-ink'}`

/** Tombol tambah di kepala halaman. Di HP hanya tandanya yang tampil. */
export const AddLink = ({ to, label }: { to: string; label: string }) => (
  <Link to={to} aria-label={label} className="key size-12 shrink-0 p-0 sm:w-auto sm:px-5" style={keyStyle('primary')}>
    <Plus size={24} strokeWidth={3.4} aria-hidden="true" />
    <span className="hidden sm:inline">{label}</span>
  </Link>
)

const AVATAR = Object.values(TINTS)

/** Inisial kakak atau anak. Warnanya dihitung dari ID, jadi orang yang sama selalu tampil sama. */
export function Avatar({ id, name, size = 48, className = '' }: { id: string; name: string; size?: number; className?: string }) {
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
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display leading-none font-bold ${className}`}
      style={{ width: size, height: size, background, color, fontSize: size * 0.4 }}
    >
      {initials}
    </span>
  )
}

/** AN-18: tanda di samping data anak. Anak tetap tidak diberi tanda. */
export const OneTimeTag = () => (
  <span className="inline-block rounded-full px-2.5 py-0.5 text-sm leading-snug font-bold whitespace-nowrap" style={{ background: TINTS.cyan[0], color: TINTS.cyan[1] }}>{text.kids.oneTime}</span>
)

export const CountBadge = ({ count, filter = false, className = '' }: { count: number; filter?: boolean; className?: string }) =>
  count > 0 && (
    <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold text-on-face ${filter ? 'bg-filter' : 'bg-danger'} ${className}`}>{count}</span>
  )

/** filter: menyaring daftar. Tanpa itu, sebuah pilihan. */
export function Chip({ active, filter = false, wrap = false, label, onClick, children }: { active: boolean; filter?: boolean; wrap?: boolean; label?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`min-h-11 shrink-0 rounded-3xl font-bold ${wrap ? 'px-2.5 py-1.5 text-[0.9rem] leading-tight text-balance min-[420px]:text-base' : 'px-4 whitespace-nowrap'} ${filter ? filterLook(active) : choiceLook(active)}`}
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
    <div ref={ref} role="group" aria-label={label} className="-mx-4 -mt-1 flex gap-2 overflow-x-auto px-4 pt-1 pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
      {children}
    </div>
  )
}

/** Bagian satu halaman, dalam satu panel. count diisi kalau setiap bagiannya berupa daftar. */
export function Tabs({ label, items }: { label: string; items: { title: string; count?: number | null; active: boolean; onClick: () => void }[] }) {
  return (
    // Lebih dari empat dibagi dua baris di HP, tiga di atas dan sisanya di bawah, supaya namanya tetap terbaca tanpa digulir.
    <div role="group" aria-label={label} className={`grid gap-1 rounded-[1.75rem] ${TRACK} ${items.length > 4 ? 'max-sm:grid-cols-6 max-sm:*:col-span-2 max-sm:[&>:nth-child(n+4)]:col-span-3 sm:auto-cols-fr sm:grid-flow-col' : 'auto-cols-fr grid-flow-col'}`}>
      {items.map(({ title, count, active, onClick }) => (
        <button
          key={title}
          type="button"
          aria-pressed={active}
          aria-label={typeof count === 'number' ? `${title} (${count})` : title}
          onClick={onClick}
          className={`flex min-h-11 flex-col items-center justify-center gap-x-2 gap-y-1 rounded-[1.4rem] px-1.5 py-1.5 text-center leading-tight sm:flex-row ${tabLook(active)}`}
        >
          <span className="grow content-center text-sm leading-tight text-balance sm:grow-0 sm:text-base">{title}</span>
          {count !== undefined && (
            <span className={`min-w-7 rounded-full px-2 text-sm leading-5 tabular-nums ${active ? 'bg-track' : 'bg-raised/60'}`}>{count?.toLocaleString('id-ID') ?? '...'}</span>
          )}
        </button>
      ))}
    </div>
  )
}

/**
 * Di HP naik dari bawah, di laptop selalu di tengah.
 * long: sedikit lebih lebar, untuk filter dan daftar nama. Isinya mengatur gulirannya sendiri.
 * cross: tanda silang di kanan judul, untuk lembar yang tidak punya tombol Batal.
 */
export function Sheet({ title, long = false, cross = long, onClose, children }: { title: string; long?: boolean; cross?: boolean; onClose: () => void; children: ReactNode }) {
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
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none animate-rise flex-col overflow-hidden rounded-t-[2.25rem] bg-surface p-0 backdrop:bg-shade/60 open:flex sm:m-auto sm:rounded-[2.25rem] ${long ? 'sm:max-w-lg' : 'sm:max-w-md'}`}
    >
      <div className="flex shrink-0 items-start gap-2 px-6 pt-6 pb-1">
        <h2 ref={heading} tabIndex={-1} className="flex-1 text-2xl leading-tight outline-none">{title}</h2>
        {cross && (
          <button type="button" aria-label={text.close} onClick={onClose} className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas">
            <X size={24} strokeWidth={3} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Judulnya diam, isinya yang bergulir. Batang gulirnya ikut di dalam lembar, di bawah sudut yang membulat. */}
      <div className={`min-h-0 flex-auto px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] ${long ? 'flex flex-col' : 'overflow-x-hidden overflow-y-auto overscroll-contain has-[.sheet-bar]:pb-0 pointer-fine:pr-2.5 pointer-fine:[scrollbar-gutter:stable]'}`}>
        {children}
      </div>
    </dialog>
  )
}

/** Satu garis tipis di atas semua layar, hanya di server percobaan yang memakai data karangan. */
export const DemoNote = () => usesSampleData && !usesRealCopy && <p className="bg-sun px-3 py-0.5 text-center text-sm font-bold text-shade">{text.demo}</p>

/** Nama periode seperti 2026-27 tidak boleh terpotong di ujung baris. */
export const KeepPeriod = ({ children }: { children: string }) =>
  children.split(/(\d{4}-\d{2})/).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part))
