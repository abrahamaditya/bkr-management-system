import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react'
import type { AppError } from '../data/api'
import { useData } from '../data/provider'
import { errorText, text } from '../text/id'
import { KidTrio } from './Art'
import { Select } from './picker'
import { Button } from './ui'

interface Loadable<T> {
  data: T | undefined
  isPending: boolean
  fetchStatus: 'fetching' | 'paused' | 'idle'
  error: AppError | null
  refetch: () => Promise<unknown>
}

/** Data lama tetap tampil saat pengambilan ulang gagal. Pesan kesalahan hanya muncul kalau memang belum ada data. */
export function Loaded<T>({ query, children }: { query: Loadable<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data)
  if (query.isPending && query.fetchStatus !== 'paused')
    return (
      <p role="status" className="py-14 text-center font-display text-lg font-bold text-muted">
        {text.loading}
      </p>
    )
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <KidTrio className="w-44 opacity-80" />
      <p className="mt-3 mb-4 font-bold text-muted">{errorText(query.error?.code ?? 'offline')}</p>
      <Button onClick={() => void query.refetch()}>{text.login.retry}</Button>
    </div>
  )
}

/** AN-13: periode di Arcadia, tahun di MDL. */
export function ScopePicker() {
  const { scope, scopes, setScope } = useData()
  return <Select look="pill" label={text.scope.label(scope)} options={scopes.map((item) => ({ value: item, label: item }))} value={scope} onChange={setScope} />
}

const ToastContext = createContext<(message: string) => void>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; key: number } | null>(null)
  const show = useCallback((message: string) => setToast({ message, key: Date.now() }), [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])
  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-[calc(1rem+env(safe-area-inset-top))] z-40 flex justify-center">
        {toast && (
          <p key={toast.key} className="animate-pop rounded-full bg-note px-6 py-3 font-display text-lg font-bold text-on-note shadow-xl">
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  )
}
