import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { underMenu } from '../config/menu'
import { BackButton } from './form'

const WIDTH = { md: 'max-w-md', '2xl': 'max-w-2xl', '3xl': 'max-w-3xl', '5xl': 'max-w-5xl', '6xl': 'max-w-6xl' }

/**
 * Rangka halaman utama, supaya judulnya selalu di tempat yang sama. Halaman yang dibuka dari Menu
 * punya tombol kembali di HP, karena aplikasi yang dipasang di iPhone tidak punya tombol itu.
 */
export function Page({ title, width = '5xl', actions, children }: { title: string; width?: keyof typeof WIDTH; actions?: ReactNode; children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <div className={`mx-auto px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:px-8 lg:pt-8 ${WIDTH[width]}`}>
      <header className="flex min-h-14 flex-wrap items-center gap-x-2">
        {pathname !== '/menu' && underMenu(pathname) && <BackButton fallback="/menu" className="lg:hidden" />}
        <h1 className="min-w-min flex-1 text-2xl leading-tight lg:text-3xl">{title}</h1>
        {/* Kalau layarnya terlalu sempit, tombolnya turun ke baris berikutnya. */}
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}
