import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { underMenu } from '../config/menu'
import { BackButton } from './form'
import { Frame, TITLE } from './Frame'

/**
 * Rangka halaman utama, supaya judulnya selalu di tempat yang sama. Halaman yang dibuka dari Menu
 * punya tombol kembali di HP, karena aplikasi yang dipasang di iPhone tidak punya tombol itu.
 */
export function Page({ title, actions, pair = false, under, children }: { title: string; actions?: ReactNode; /** Dua tombol bertulisan. Di HP keduanya sama lebar di bawah judul. */ pair?: boolean; /** Di bawah judul, misalnya bulan yang sedang dilihat. */ under?: ReactNode; children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <Frame
      head={
        <>
          <header className="flex min-h-13 flex-wrap items-center gap-x-2">
            {pathname !== '/menu' && underMenu(pathname) && <BackButton fallback="/menu" className="lg:hidden" />}
            <h1 className={`min-w-fit flex-1 ${TITLE}`}>{title}</h1>
            {/* Kalau layarnya terlalu sempit, tombolnya turun ke baris berikutnya. */}
            {actions && <div className={`ml-auto flex items-center gap-2 ${pair ? 'max-sm:mt-3 max-sm:w-full max-sm:items-stretch max-sm:*:flex-1 max-sm:*:justify-center max-sm:*:text-center' : ''}`}>{actions}</div>}
          </header>
          {under && <div className="mt-3">{under}</div>}
        </>
      }
    >
      {children}
    </Frame>
  )
}
