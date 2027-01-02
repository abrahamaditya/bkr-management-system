import type { ReactNode } from 'react'

/**
 * Rangka yang sama dari halaman masuk sampai halaman sambutan: top di atas latar halaman, isinya di lembar putih.
 * Di HP lembarnya menempel ke bawah layar, di laptop menjadi kotak di tengah.
 * tall: lembarnya mengisi sisa layar, untuk halaman yang isinya kolom isian.
 */
export const Backdrop = ({ top, bg, tall = false, children }: { top: ReactNode; bg?: ReactNode; tall?: boolean; children: ReactNode }) => (
  <main data-backdrop="" className="relative flex min-h-dvh flex-col overflow-hidden sm:justify-center sm:py-8">
    {bg}
    <div className={`relative z-1 mx-auto flex w-full max-w-lg flex-col ${tall ? '' : 'flex-1 justify-end sm:flex-none'} pt-[calc(1rem+env(safe-area-inset-top))]`}>
      <div className="px-5">{top}</div>
    </div>
    <div className={`paper relative z-1 mx-auto w-full max-w-lg rounded-t-[2.5rem] bg-sheet px-5 pt-7 pb-[calc(1.75rem+env(safe-area-inset-bottom))] sm:rounded-[2.5rem] sm:px-8 sm:pb-8 ${tall ? 'flex-1 sm:flex-none' : ''}`}>
      {children}
    </div>
  </main>
)
