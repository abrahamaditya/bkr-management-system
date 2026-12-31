import type { ReactNode } from 'react'

export const TITLE = 'text-[1.65rem] leading-tight font-extrabold lg:text-[2rem] lg:leading-tight'

/** Halaman tanpa judul di atas, misalnya selama datanya dimuat atau kalau yang dicari tidak ada. */
export const Blank = ({ children }: { children: ReactNode }) => (
  <Frame head={<div className="min-h-13" />}>
    <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center">{children}</div>
  </Frame>
)

/**
 * Rangka semua halaman. Di HP judulnya di atas latar halaman dan isinya di lembar putih yang naik sampai ke judul.
 * Di laptop keduanya berada di panel putih di samping menu (AppShell).
 * Lebar dan jarak tepinya sama, supaya judul dan isi tidak bergeser waktu berpindah menu.
 */
export const Frame = ({ head, className = '', children }: { head: ReactNode; className?: string; children: ReactNode }) => (
  <>
    <div className="mx-auto w-full max-w-6xl px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-4 lg:px-8 lg:pt-8 lg:pb-6">{head}</div>
    <div className="paper flex flex-1 flex-col rounded-t-[2rem] bg-sheet pt-6 pb-(--foot) lg:rounded-none lg:pt-0">
      <div className={`mx-auto w-full max-w-6xl flex-1 px-4 lg:px-8 ${className}`}>{children}</div>
    </div>
  </>
)
