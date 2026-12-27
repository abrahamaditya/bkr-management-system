import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSightings, startScanner, type ScannerState } from './scanner'

vi.mock('./qr', () => ({ prepareReader: () => Promise.resolve(), readCodes: () => Promise.resolve([]) }))

describe('Kartu di depan kamera', () => {
  it('diteruskan sekali selama terlihat, dan lagi setelah diangkat', () => {
    const codes: string[] = []
    const sighted = createSightings((code) => codes.push(code))
    for (let at = 0; at <= 6000; at += 100) sighted(['A'], at)
    expect(codes).toEqual(['A'])
    sighted([], 6100)
    sighted(['A'], 7000)
    expect(codes).toEqual(['A'])
    sighted(['A'], 8600)
    expect(codes).toEqual(['A', 'A'])
  })
  it('dua kartu yang terlihat bersamaan masing-masing diteruskan sekali', () => {
    const codes: string[] = []
    const sighted = createSightings((code) => codes.push(code))
    for (let at = 0; at <= 3000; at += 100) sighted(at % 200 === 0 ? ['A', 'B'] : ['B'], at)
    expect(codes).toEqual(['A', 'B'])
  })
})

describe('Kamera', () => {
  let stop: () => void
  let states: ScannerState[]
  const track = { stop: vi.fn(), addEventListener: vi.fn() }
  const getUserMedia = vi.fn()
  const camera = { getTracks: () => [track], getVideoTracks: () => [track] }
  const show = (state: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }
  const start = () => {
    states = []
    const video = document.createElement('video')
    video.play = () => Promise.resolve()
    stop = startScanner(video, () => {}, (state) => states.push(state))
  }
  beforeEach(() => {
    vi.clearAllMocks()
    getUserMedia.mockReset().mockResolvedValue(camera)
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  })
  afterEach(() => {
    stop()
    show('visible')
  })

  it.each([
    ['NotAllowedError', 'denied', 1],
    ['NotFoundError', 'missing', 1],
    ['NotReadableError', 'busy', 2],
    ['Aneh', 'unknown', 2],
  ])('%s menjadi pesan %s', async (name, expected, tries) => {
    getUserMedia.mockRejectedValue(new DOMException('', name))
    start()
    await vi.waitFor(() => expect(states).toEqual(['opening', expected]))
    expect(getUserMedia).toHaveBeenCalledTimes(tries)
  })
  it('ukuran yang ditolak HP diganti ukuran bawaan', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('', 'NotReadableError'))
    start()
    await vi.waitFor(() => expect(states).toEqual(['opening', 'ready']))
  })
  it('alamat tanpa https diberi pesan sendiri', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    start()
    expect(states).toEqual(['opening', 'insecure'])
  })
  it('kamera mati saat aplikasi disembunyikan dan menyala lagi saat dibuka', async () => {
    start()
    await vi.waitFor(() => expect(states).toEqual(['opening', 'ready']))
    expect(track.stop).not.toHaveBeenCalled()
    show('hidden')
    expect(track.stop).toHaveBeenCalledTimes(1)
    show('visible')
    await vi.waitFor(() => expect(states).toEqual(['opening', 'ready', 'opening', 'ready']))
    stop()
    expect(track.stop).toHaveBeenCalledTimes(2)
  })
  it('kamera yang baru terbuka setelah layar ditinggalkan langsung dimatikan', async () => {
    let answer = (_: unknown) => {}
    getUserMedia.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    start()
    stop()
    answer(camera)
    await vi.waitFor(() => expect(track.stop).toHaveBeenCalledTimes(1))
    expect(states).toEqual(['opening'])
  })
})
