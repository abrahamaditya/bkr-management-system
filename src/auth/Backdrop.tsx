import type { ReactNode } from 'react'
import { HighSky, Scenery } from '../components/Art'

/** Latar langit dan bukit yang sama dari halaman masuk sampai halaman sambutan. */
export const Backdrop = ({ children, clear = false }: { children: ReactNode; clear?: boolean }) => (
  <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-sky">
    {!clear && <HighSky className="absolute inset-x-0 top-[env(safe-area-inset-top)] -z-10 mx-auto w-full max-w-2xl" />}
    <Scenery kids={false} sky={false} className="absolute inset-x-0 bottom-0 -z-10 h-56 w-full lg:h-72" />
    <div className="relative mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {children}
    </div>
  </main>
)
