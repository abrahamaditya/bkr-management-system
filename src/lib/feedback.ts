// Bunyi dan getar pendek supaya petugas tahu hasil scan tanpa melihat layar.
import { devicePrefs, type ToneSet } from './device'

export type FeedbackKind = 'success' | 'repeat' | 'error'
interface Voice {
  wave: OscillatorType
  /** Lama satu nada, dalam detik. */
  length: number
  gap: number
  notes: Record<FeedbackKind, number[]>
}
/** Di setiap pilihan suara, berhasil naik, sudah absen datar, dan gagal turun. */
const VOICES: Record<ToneSet, Voice> = {
  ceria: { wave: 'triangle', length: 0.15, gap: 0.09, notes: { success: [660, 990], repeat: [440], error: [220, 180] } },
  lembut: { wave: 'sine', length: 0.28, gap: 0.14, notes: { success: [523, 784], repeat: [392], error: [262, 196] } },
  lonceng: { wave: 'sine', length: 0.6, gap: 0.12, notes: { success: [1047, 1319, 1568], repeat: [880], error: [330, 247] } },
}
const VIBRATION: Record<FeedbackKind, number | number[]> = { success: 60, repeat: [40, 60, 40], error: [120, 60, 120] }

let context: AudioContext | null = null

/** iPhone hanya mengizinkan suara yang disiapkan saat layar disentuh. */
export function prepareSound() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  if (context.state !== 'running') void context.resume().catch(() => {})
}

/** iPhone tidak bisa digetarkan dari browser. */
export const canVibrate = () => typeof navigator.vibrate === 'function'

export function feedback(kind: FeedbackKind) {
  const { sound, volume, tone, vibrate } = devicePrefs()
  if (vibrate && canVibrate()) navigator.vibrate(VIBRATION[kind])
  if (sound && volume > 0) play(kind, tone, volume)
}

export function play(kind: FeedbackKind, tone: ToneSet, volume: number) {
  prepareSound()
  if (!context) return
  const { wave, length, gap, notes } = VOICES[tone]
  const start = context.currentTime
  // Telinga mendengar kerasnya suara secara kuadrat, jadi 50% terdengar kira-kira setengahnya.
  const peak = Math.max(0.0011, 0.5 * (volume / 100) ** 2)
  notes[kind].forEach((frequency, i) => {
    const oscillator = context!.createOscillator()
    const gain = context!.createGain()
    const at = start + i * gap
    oscillator.type = wave
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(peak, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + length)
    oscillator.connect(gain).connect(context!.destination)
    oscillator.start(at)
    oscillator.stop(at + length + 0.01)
  })
}
