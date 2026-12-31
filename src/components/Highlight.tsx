import { createContext, use, useMemo, type ReactNode } from 'react'
import { searchPattern, splitMatches } from '../domain/search'
import { text } from '../text/id'

const Pattern = createContext<RegExp | null>(null)

/** Daftar hasil pencarian. Setiap Highlight di dalamnya menandai potongan yang sama dengan isi kolom cari. */
export const Searched = ({ query, children }: { query: string; children: ReactNode }) => (
  <Pattern value={useMemo(() => searchPattern(query), [query])}>{children}</Pattern>
)

/** Teks yang ikut dicari, dengan tanda kuning di potongan yang cocok. Di dalam flex harus dibungkus span, supaya spasinya tidak hilang. */
export function Highlight({ children }: { children: string }) {
  const pattern = use(Pattern)
  if (!pattern) return children
  return splitMatches(children, pattern).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

/** "Kak Nia". Yang dicari hanya namanya, supaya mengetik "ka" tidak menandai semua kakak. */
export const CalledName = ({ children }: { children: string }) => <>{text.account.kak('')}<Highlight>{children}</Highlight></>
