// Mengirim notifikasi yang sudah waktunya, lalu mencatat hasilnya (NT-7).
import { compose, type Notice } from './notice.ts'
import { createSigner, encrypt, type PushTarget, type VapidKeys } from './webpush.ts'

export interface DeliverOptions {
  rpc: (name: 'take_notices' | 'finish_notices', args?: Record<string, unknown>) => Promise<unknown>
  keys: VapidKeys
  /** Alamat yang bisa dihubungi layanan push kalau kirimannya bermasalah, dalam bentuk mailto: atau https:. */
  subject: string
  fetch?: typeof fetch
  now?: number
}
/** gone: izinnya sudah dicabut. retry: dicoba lagi oleh database setelah 2 menit. */
type Outcome = 'sent' | 'gone' | 'retry'

export async function deliver({ rpc, keys, subject, fetch: send = fetch, now = Date.now() }: DeliverOptions) {
  const notices = (await rpc('take_notices')) as Notice[]
  const count: Record<Outcome, number> = { sent: 0, gone: 0, retry: 0 }
  if (notices.length === 0) return count
  const authorize = createSigner(keys, subject)

  async function push(target: PushTarget, payload: string, ttl: number, urgent: boolean): Promise<Outcome> {
    try {
      const response = await send(target.endpoint, {
        method: 'POST',
        headers: {
          authorization: await authorize(target.endpoint),
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          ttl: String(ttl),
          urgency: urgent ? 'high' : 'normal',
        },
        body: await encrypt(payload, target),
        signal: AbortSignal.timeout(10_000),
      })
      if (response.ok) return 'sent'
      if (response.status === 404 || response.status === 410) return 'gone'
      // Alamat lengkapnya rahasia, jadi yang dicatat hanya nama layanannya.
      console.error(`Push ditolak ${new URL(target.endpoint).host}: ${response.status}`)
    } catch (error) {
      console.error(`Push gagal ke ${new URL(target.endpoint).host}: ${error instanceof Error ? error.name : 'galat'}`)
    }
    return 'retry'
  }

  const done: number[] = []
  const gone = new Set<string>()
  await Promise.all(
    notices.map(async (notice) => {
      const words = compose(notice)
      const ttl = Math.max(60, Math.round((Date.parse(notice.expires_at) - now) / 1000))
      const outcomes = await Promise.all(
        notice.devices.map(async (device) => {
          const outcome = await push(device, JSON.stringify({ ...words, silent: device.silent }), ttl, notice.kind !== 'jadwal')
          count[outcome] += 1
          if (outcome === 'gone') gone.add(device.id)
          return outcome
        }),
      )
      if (!outcomes.includes('retry')) done.push(notice.id)
    }),
  )
  await rpc('finish_notices', { p_done: done, p_gone: [...gone] })
  return count
}
