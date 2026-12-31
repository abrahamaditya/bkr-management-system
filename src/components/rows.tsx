import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { text } from '../text/id'
import { Felt, type FeltName } from './Felt'
import { Highlight } from './Highlight'

/** Lebar tiga kolom di laptop, dipakai bersama oleh barisnya dan nama kolomnya. */
const THREE = 'lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,5fr)]'

/** Daftar utama satu halaman. Langsung di atas lembar tanpa kotak, barisnya dipisah garis tipis. head menamai kolom angkanya sekali di atas, columns menamai ketiga kolom LinkRow yang memakai middle (hanya di laptop). */
export const Rows = ({ label, head, columns, children }: { label?: string; head?: [string, string]; columns?: [string, string, string]; children: ReactNode }) => (
  <div>
    {head && (
      <div aria-hidden="true" className="sticky top-[env(safe-area-inset-top)] z-1 -mx-1 flex justify-between gap-3 bg-sheet py-2 pr-9 pl-1 text-sm font-bold text-muted">
        {head.map((name) => <span key={name}>{name}</span>)}
      </div>
    )}
    {columns && (
      <div aria-hidden="true" className={`sticky top-0 z-1 hidden gap-6 border-b border-line bg-sheet py-2 pr-9 pl-16 text-sm font-bold text-muted lg:grid ${THREE}`}>
        {columns.map((name) => <span key={name}>{name}</span>)}
      </div>
    )}
    <ul aria-label={label} className="divide-y divide-line">{children}</ul>
  </div>
)

/** Peringkat di kiri nama. Tiga teratas mendapat medali, selebihnya angka. Tanpa rank tempatnya tetap ada, supaya namanya lurus. */
export const Place = ({ rank }: { rank?: number }) => (
  <span className="w-9 shrink-0 text-center font-display text-lg font-bold text-muted tabular-nums">
    {rank && (
      <>
        <span className="sr-only">{text.ranking.place(rank)} </span>
        {rank <= 3 ? <Felt name={`medal-${rank}` as FeltName} className="-my-1 size-10 max-w-none -translate-x-0.5" /> : <span aria-hidden="true">{rank}</span>}
      </>
    )}
  </span>
)

export const RowArrow = () => <ChevronRight size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />

/** Satu baris yang membuka halaman lain. under: penanda di bawah judulnya, misalnya ID. Di laptop keterangannya pindah ke kolom kedua, jadi daftarnya terbaca seperti tabel. middle: kolom di antaranya. Di HP letaknya sebaris dengan keterangan itu. */
export const LinkRow = ({ to, lead, title, under, middle, end, children }: { to: string; lead?: ReactNode; title: string; under?: ReactNode; middle?: ReactNode; end?: ReactNode; children?: ReactNode }) => (
  <li className="[contain-intrinsic-size:auto_5rem] [content-visibility:auto]">
    <Link to={to} className="-mx-2 flex min-h-20 items-center gap-4 rounded-3xl px-2 py-3.5 hover:bg-tile">
      {lead}
      <span className={`min-w-0 flex-1 lg:grid lg:items-center lg:gap-6 ${middle ? THREE : 'lg:grid-cols-2'}`}>
        <span className="block">
          <span className="line-clamp-2 row-title"><Highlight>{title}</Highlight></span>
          {under && <span className="mt-0.5 block text-[0.95rem] leading-snug text-muted">{under}</span>}
        </span>
        {middle ? (
          <span className="mt-1.5 flex flex-wrap items-center gap-y-1.5 text-[0.95rem] leading-snug text-muted lg:contents">
            <span>{middle}</span>
            <span>{children}</span>
          </span>
        ) : (
          <span className="mt-1 block text-[0.95rem] leading-snug text-muted empty:hidden lg:mt-0">{children}</span>
        )}
      </span>
      {end}
      <RowArrow />
    </Link>
  </li>
)
