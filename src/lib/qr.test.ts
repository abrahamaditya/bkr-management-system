// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { beforeAll, describe, expect, it } from 'vitest'
import { prepareZXingModule } from 'zxing-wasm/reader'
import { prepareZXingModule as prepareWriter, writeBarcode } from 'zxing-wasm/writer'
import { readCodes } from './qr'

const binary = (name: string) => {
  const file = readFileSync(createRequire(import.meta.url).resolve(name))
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
}
beforeAll(async () => {
  await prepareWriter({ overrides: { wasmBinary: binary('zxing-wasm/writer/zxing_writer.wasm') }, fireImmediately: true })
  await prepareZXingModule({ overrides: { wasmBinary: binary('zxing-wasm/reader/zxing_reader.wasm') }, fireImmediately: true })
})

const SIZE = 640
interface Look { width?: number; rotate?: number; blur?: number; light?: number; grain?: number }
/** Meniru gambar kamera: kartu di atas latar cokelat, bisa jauh, miring, buram, atau gelap. */
async function photo(content: string, { width = 0.4, rotate = 0, blur = 0, light = 1, grain = 0 }: Look = {}): Promise<ImageData> {
  const { svg } = await writeBarcode(content, { format: 'QRCode', scale: 10 })
  const side = Math.round(SIZE * width)
  const card = await sharp(Buffer.from(svg))
    .resize(side, side, { kernel: 'nearest' })
    .extend({ top: 14, bottom: 14, left: 14, right: 14, background: '#fff' })
    .rotate(rotate, { background: '#998877' })
    .png()
    .toBuffer()
  const scene = await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#998877' } }).composite([{ input: card }]).png().toBuffer()
  let image = sharp(scene)
  if (blur > 0) image = image.blur(blur)
  const pixels = Uint8ClampedArray.from(await image.linear(light, 0).ensureAlpha().raw().toBuffer())
  let seed = 7
  if (grain > 0)
    for (let i = 0; i < pixels.length; i += 4) {
      seed = (seed * 16807) % 2147483647
      const change = ((seed / 2147483647) * 2 - 1) * grain
      for (const channel of [0, 1, 2]) pixels[i + channel] = pixels[i + channel]! + change
    }
  return { data: pixels, width: SIZE, height: SIZE, colorSpace: 'srgb' } as ImageData
}

describe('AB-7 membaca QR kartu', () => {
  it.each<[string, Look]>([
    ['dekat', { width: 0.8 }],
    ['jauh', { width: 0.14 }],
    ['miring', { rotate: 33 }],
    ['terbalik', { rotate: 180 }],
    ['buram', { blur: 3 }],
    ['gelap dan berbintik', { light: 0.25, grain: 12 }],
  ])('%s', async (_, look) => {
    expect(await readCodes(await photo('KZTR-4821', look))).toEqual(['KZTR-4821'])
  })
  it('gambar tanpa QR tidak menghasilkan apa-apa', async () => {
    expect(await readCodes(await photo('KZTR-4821', { width: 0.02 }))).toEqual([])
  })
})
