import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { branch } from '../config/current'
import { watched } from './connection'

/** Sinyal lemah lebih sering menggantung daripada gagal. Setelah ini permintaannya dianggap gagal, supaya bisa dicoba lagi. */
const LIMIT_MS = 20_000

export function connect(url: string, key: string, fetcher: typeof fetch = (...request) => fetch(...request)): SupabaseClient {
  const ask = watched(url, key, fetcher)
  return createClient(url, key, {
    // pkce: yang kembali lewat alamat hanya kode sekali pakai, bukan kunci akunnya.
    auth: { storageKey: `bkr-${branch.id}-sesi`, flowType: 'pkce' },
    global: { fetch: (input, init) => ask(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(LIMIT_MS) }) },
  })
}

/** Server dev selalu memakai database di laptop ini, lewat alamatnya sendiri. Database prod hanya dipakai hasil build. */
export const usesSampleData = import.meta.env.DEV
/** Server dev yang diisi ekspor aplikasi lama lewat DATA_ASLI. */
export const usesRealCopy = import.meta.env.VITE_REAL_COPY === 'ya'

/** null berarti hasil build ini dibuat tanpa kunci database. */
export function openSupabase(): SupabaseClient | null {
  if (usesSampleData) return connect(location.origin, 'lokal')
  const key = import.meta.env.VITE_SUPABASE_KEY
  return key ? connect(branch.supabaseUrl, key) : null
}
