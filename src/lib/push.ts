// Menyalakan notifikasi di browser ini. Pengirimnya ada di supabase/functions.
import type { SupabaseClient } from '@supabase/supabase-js'
import { AppError, type Api, type PushDevice } from '../data/api'
import { devicePrefs } from './device'

/** Kunci publik pengirim. Kosong berarti notifikasi belum dipasang di cabang ini. */
const publicKey = () => import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''

export type PushBlocker = 'unset' | 'install' | 'unsupported' | 'denied'
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function pushBlocker(): PushBlocker | null {
  if (!publicKey()) return 'unset'
  // iPhone hanya mengizinkan notifikasi untuk aplikasi yang sudah ditaruh di layar utama.
  if (isApplePhone() && !isInstalled()) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission === 'denied' ? 'denied' : null
}

/** Di server dev tidak ada sw.js dari build, jadi yang dipasang hanya bagian notifikasinya. */
async function worker() {
  if (import.meta.env.DEV) await navigator.serviceWorker.register('/push-sw.js')
  return navigator.serviceWorker.ready
}
/** Layanan push yang diblokir jaringan bisa tidak menjawab sama sekali. */
const inTime = <T,>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new AppError('notifikasi_gagal')), 20_000))])

function bytes(base64url: string) {
  const binary = atob(base64url.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}
const sameKey = (subscription: PushSubscription) => {
  const used = subscription.options.applicationServerKey
  return !used || new Uint8Array(used).toString() === bytes(publicKey()).toString()
}

function deviceName() {
  const agent = navigator.userAgent
  const system = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Windows', 'Windows'], ['Mac OS', 'Mac']].find(([sign]) => agent.includes(sign!))
  return system?.[1] ?? 'Browser'
}
function describe(subscription: PushSubscription): PushDevice {
  const { endpoint, keys } = subscription.toJSON()
  return { endpoint: endpoint!, p256dh: keys!.p256dh!, auth: keys!.auth!, silent: devicePrefs().quietNotices, label: deviceName() }
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushBlocker()) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function subscribe() {
  const { pushManager } = await worker()
  const existing = await pushManager.getSubscription()
  if (existing && sameKey(existing)) return existing
  // Kunci pengirimnya sudah diganti, jadi langganan lama tidak bisa dikirimi lagi.
  await existing?.unsubscribe()
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey()) })
}

/** Harus dipanggil langsung setelah tombol ditekan, karena browser hanya mau bertanya saat itu. False kalau tidak diizinkan. */
export async function turnOnPush(api: Api): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false
  try {
    await api.savePushDevice(describe(await inTime(subscribe())))
  } catch (error) {
    throw error instanceof AppError ? error : new AppError('notifikasi_gagal')
  }
  return true
}

export async function turnOffPush(api: Api) {
  const subscription = await currentSubscription()
  if (!subscription) return
  await api.removePushDevice(subscription.endpoint)
  await subscription.unsubscribe()
}

/** Setiap aplikasi dibuka: alamat push bisa diganti browser sewaktu-waktu, dan akun yang masuk bisa berbeda (NT-6). */
export async function syncPush(api: Api) {
  if (pushBlocker() || Notification.permission !== 'granted') return
  if (await currentSubscription()) await api.savePushDevice(describe(await inTime(subscribe())))
}

/** Setelah keluar, HP ini tidak lagi menerima pengingat untuk akun itu. Gagalnya tidak menahan proses keluar. */
export async function leavePush(client: SupabaseClient) {
  const subscription = await currentSubscription().catch(() => null)
  if (!subscription) return
  const removed = Promise.resolve(client.rpc('remove_push_device', { p_endpoint: subscription.endpoint }))
  await Promise.race([removed, new Promise((resolve) => setTimeout(resolve, 3000))]).catch(() => {})
  await subscription.unsubscribe().catch(() => {})
}
