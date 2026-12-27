import { useSyncExternalStore } from 'react'

const wide = () => window.matchMedia?.('(min-width: 64rem)')
const watch = (changed: () => void) => {
  const media = wide()
  media?.addEventListener('change', changed)
  return () => media?.removeEventListener('change', changed)
}
/** Lebar yang sama dengan `lg:` di Tailwind, untuk layar yang susunannya memang berbeda di laptop. */
export const useWide = () => useSyncExternalStore(watch, () => wide()?.matches ?? false)
