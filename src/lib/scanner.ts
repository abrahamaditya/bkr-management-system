import { prepareReader, readCodes } from './qr'

export type CameraProblem = 'denied' | 'busy' | 'missing' | 'insecure' | 'unknown'
export type ScannerState = 'opening' | 'ready' | CameraProblem

const SIZE = 640
const PAUSE_MS = 60
/** Kartu yang masih di depan kamera tidak dibaca ulang sampai hilang selama ini. */
const GONE_MS = 1500

const PROBLEMS: Record<string, CameraProblem> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotReadableError: 'busy',
  NotFoundError: 'missing',
  OverconstrainedError: 'missing',
}

async function openCamera() {
  const facingMode = { ideal: 'environment' }
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } } })
  } catch (error) {
    const { name } = error as Error
    if (name === 'NotAllowedError' || name === 'NotFoundError') throw error
    // Ada HP yang gagal membuka ukuran itu, tetapi mau dengan ukuran bawaannya.
    return navigator.mediaDevices.getUserMedia({ video: { facingMode } })
  }
}

/** Meneruskan setiap kartu satu kali selama kartu itu terlihat. */
export function createSightings(onCode: (code: string) => void) {
  const seen = new Map<string, number>()
  return (codes: string[], at: number) => {
    for (const code of codes) {
      const last = seen.get(code)
      seen.set(code, at)
      if (last === undefined || at - last > GONE_MS) onCode(code)
    }
  }
}

/** Menyalakan kamera di elemen video dan membaca QR terus-menerus sampai fungsi yang dikembalikan dipanggil. */
export function startScanner(video: HTMLVideoElement, onCode: (code: string) => void, onState: (state: ScannerState) => void) {
  const sighted = createSightings(onCode)
  const canvas = document.createElement('canvas')
  // Setiap kali kamera dibuka atau ditutup, putaran yang lama berhenti sendiri.
  let round = 0
  let stream: MediaStream | null = null
  let awake: WakeLockSentinel | null = null

  function close() {
    round++
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
    video.srcObject = null
    void awake?.release()
    awake = null
  }

  async function look(mine: number) {
    if (mine !== round) return
    const side = Math.min(video.videoWidth, video.videoHeight)
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && side > 0) {
      const size = Math.min(side, SIZE)
      if (canvas.width !== size) canvas.width = canvas.height = size
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size)
      const codes = await readCodes(context.getImageData(0, 0, size, size))
      if (mine !== round) return
      sighted(codes, performance.now())
    }
    setTimeout(() => void look(mine).catch(() => fail(mine, 'unknown')), PAUSE_MS)
  }

  function fail(mine: number, problem: CameraProblem) {
    if (mine !== round) return
    close()
    onState(problem)
  }

  async function open() {
    close()
    const mine = round
    onState('opening')
    if (!navigator.mediaDevices) return fail(mine, window.isSecureContext ? 'missing' : 'insecure')
    try {
      const [camera] = await Promise.all([openCamera(), prepareReader()])
      if (mine !== round) return camera.getTracks().forEach((track) => track.stop())
      stream = camera
      // Aplikasi lain bisa merebut kamera di tengah jalan.
      camera.getVideoTracks()[0]?.addEventListener('ended', () => fail(mine, 'busy'))
      video.srcObject = camera
      await video.play()
      if (mine !== round) return
      onState('ready')
      // Petugas tidak menyentuh layar saat memindai, jadi layar dijaga tetap menyala.
      const lock = await navigator.wakeLock?.request('screen').catch(() => null)
      if (mine === round) awake = lock ?? null
      else void lock?.release()
    } catch (error) {
      return fail(mine, PROBLEMS[(error as Error).name] ?? 'unknown')
    }
    void look(mine).catch(() => fail(mine, 'unknown'))
  }

  const visibility = () => (document.visibilityState === 'visible' ? void open() : close())
  document.addEventListener('visibilitychange', visibility)
  void open()
  return () => {
    document.removeEventListener('visibilitychange', visibility)
    close()
  }
}
