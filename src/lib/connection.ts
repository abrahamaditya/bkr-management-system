// Sambungan ke database, dinilai dari permintaan yang benar-benar dikirim. Browser sendiri hanya tahu ada tidaknya jaringan,
// jadi Wi-Fi tanpa internet dan server yang mati harus diperiksa di sini.
import { useSyncExternalStore } from 'react'
import { text, type ErrorCode } from '../text/id'

/**
 * internet: HP ini tidak tersambung ke jaringan mana pun. unreachable: ada jaringan, tetapi tidak ada yang menjawab.
 * server: situsnya menjawab, databasenya tidak. laptop: server dev di laptop ini berhenti.
 */
export type Cut = 'internet' | 'unreachable' | 'server' | 'laptop'

/** Pemeriksaannya dianggap tidak dijawab setelah ini. */
const CHECK_MS = 8000
/** Permintaan biasa yang belum dijawab selama ini membuat sambungannya diperiksa, tanpa menunggu permintaannya habis waktu. */
const PATIENCE_MS = 6000

let cut: Cut | null = null
let answeredAt = 0
let checking = false
const listeners = new Set<() => void>()
function set(next: Cut | null) {
  if (next === cut) return
  cut = next
  for (const listener of listeners) listener()
}

/** Supabase dan pelindungnya menjawab dengan kode ini kalau databasenya mati atau penuh. 500 hanya kesalahan satu permintaan. */
export const isDown = (status: number) => status === 502 || status === 503 || status === 504 || status >= 520

/** Membungkus semua permintaan ke database, supaya setiap jawabannya ikut menentukan keadaan sambungan. */
export function watched(url: string, key: string, fetcher: typeof fetch): typeof fetch {
  const answers = (address: string, init: RequestInit) =>
    fetcher(address, { ...init, cache: 'no-store', signal: AbortSignal.timeout(CHECK_MS) }).then(({ status }) => !isDown(status), () => false)

  /** Satu permintaan yang gagal belum tentu berarti putus, jadi situs dan databasenya ditanya sekali lagi. */
  async function check(since: number) {
    if (!navigator.onLine) return set('internet')
    if (checking) return
    checking = true
    const [site, database] = await Promise.all([
      answers(`${location.origin}/`, { method: 'HEAD' }),
      answers(`${url}/rest/v1/rpc/app_branch`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: '{}' }),
    ])
    checking = false
    if (answeredAt > since) return
    if (!navigator.onLine) set('internet')
    else if (database) set(null)
    else set(new URL(url).origin === location.origin ? 'laptop' : site ? 'server' : 'unreachable')
  }

  return async (input, init) => {
    const since = Date.now()
    const patience = setTimeout(() => void check(since), PATIENCE_MS)
    try {
      const answer = await fetcher(input, init)
      if (isDown(answer.status)) void check(since)
      else {
        answeredAt = Date.now()
        set(null)
      }
      return answer
    } catch (error) {
      void check(since)
      throw error
    } finally {
      clearTimeout(patience)
    }
  }
}

window.addEventListener('offline', () => set('internet'))

export const connectionCut = () => cut
export const useCut = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, connectionCut)

/** Judul dan saran untuk halaman yang tidak bisa menampilkan apa pun. Selama masih diperiksa, sebabnya belum disebut. */
export const cutText = (reason: Cut | null) => text.connection[reason ?? 'unreachable']
export const errorText = (code: ErrorCode): string => {
  if (code !== 'offline') return text.errors[code]
  const { title, body } = cutText(cut)
  return `${title}. ${body}`
}
