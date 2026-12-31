// Pengaturan yang hanya berlaku di HP atau laptop ini: tampilan, suara, dan getar.
import { useSyncExternalStore } from 'react'
import { branch } from '../config/current'

export const THEMES = ['light', 'dark', 'device'] as const
export type Theme = (typeof THEMES)[number]
export const TONE_SETS = ['ceria', 'lembut', 'lonceng'] as const
export type ToneSet = (typeof TONE_SETS)[number]
export interface DevicePrefs {
  theme: Theme
  sound: boolean
  /** 0 sampai 100 */
  volume: number
  tone: ToneSet
  vibrate: boolean
  /** Notifikasi masuk tanpa bunyi. */
  quietNotices: boolean
}
const DEFAULTS: DevicePrefs = { theme: 'light', sound: true, volume: 60, tone: 'ceria', vibrate: true, quietNotices: false }

/** Dibaca juga oleh skrip di index.html, supaya layarnya tidak sempat putih sebelum gelap. */
export const PREFS_KEY = 'bkr-perangkat'
const listeners = new Set<() => void>()
/** Hasil bacaan terakhir, supaya isinya tetap benda yang sama selama tidak ada yang berubah. */
let last: { raw: string | null; prefs: DevicePrefs } | null = null
/** Dipakai kalau browser menolak menyimpan, misalnya di mode penyamaran. */
let unsaved: string | null = null

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback)
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
function stored() {
  try {
    return unsaved ?? localStorage.getItem(PREFS_KEY)
  } catch {
    return unsaved
  }
}
function parse(raw: string | null): DevicePrefs {
  let saved: Partial<Record<keyof DevicePrefs, unknown>> = {}
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}')
    if (parsed && typeof parsed === 'object') saved = parsed
  } catch {
    // Isi yang rusak dianggap belum pernah diatur.
  }
  return {
    theme: pick(saved.theme, THEMES, DEFAULTS.theme),
    sound: flag(saved.sound, DEFAULTS.sound),
    volume: typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100 ? saved.volume : DEFAULTS.volume,
    tone: pick(saved.tone, TONE_SETS, DEFAULTS.tone),
    vibrate: flag(saved.vibrate, DEFAULTS.vibrate),
    quietNotices: flag(saved.quietNotices, DEFAULTS.quietNotices),
  }
}
export function devicePrefs(): DevicePrefs {
  const raw = stored()
  if (!last || last.raw !== raw) last = { raw, prefs: parse(raw) }
  return last.prefs
}

const changed = () => {
  applyTheme()
  for (const listener of listeners) listener()
}
export function savePrefs(change: Partial<DevicePrefs>) {
  const raw = JSON.stringify({ ...devicePrefs(), ...change })
  try {
    localStorage.setItem(PREFS_KEY, raw)
    unsaved = null
  } catch {
    unsaved = raw
  }
  changed()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useDevicePrefs = () => useSyncExternalStore(subscribe, devicePrefs)

const wantsDark = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null)
export const isDark = () => {
  const { theme } = devicePrefs()
  return theme === 'dark' || (theme === 'device' && (wantsDark()?.matches ?? false))
}
function applyTheme() {
  const dark = isDark()
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? branch.themeColorDark : branch.themeColor)
}

/** Dipanggil sekali waktu aplikasi dibuka. */
export function watchDevice() {
  applyTheme()
  wantsDark()?.addEventListener('change', applyTheme)
  // Diubah dari tab lain di browser yang sama.
  window.addEventListener('storage', (event) => {
    if (event.key === PREFS_KEY) changed()
  })
}
