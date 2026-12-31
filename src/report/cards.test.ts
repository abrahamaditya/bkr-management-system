// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { crc32 } from 'node:zlib'
import { beforeAll, describe, expect, it } from 'vitest'
import { prepareZXingModule } from 'zxing-wasm/reader'
import { CARD, layoutCard, plainName, WIDEST } from '../domain/card'
import { readCodes } from '../lib/qr'
import { prepareWriter, qrMatrix, type Matrix } from '../lib/qr-write'
import { fileName, PRINT_SIZE } from './cards'

const binary = (name: string) => {
  const file = readFileSync(createRequire(import.meta.url).resolve(name))
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
}
beforeAll(async () => {
  await prepareWriter({ overrides: { wasmBinary: binary('zxing-wasm/writer/zxing_writer.wasm') }, fireImmediately: true })
  await prepareZXingModule({ overrides: { wasmBinary: binary('zxing-wasm/reader/zxing_reader.wasm') }, fireImmediately: true })
})
/** Kira-kira selebar huruf font kartu. */
const measure = (value: string, size: number) => value.length * size * 0.9
const layout = (name: string) => layoutCard({ id: 'KZTR-4821', name }, measure)

describe('KR-8 tata letak kartu', () => {
  it('ukuran dan letaknya sama dengan skrip yang mencetak batch sebelumnya', () => {
    expect(CARD).toEqual({ width: 2768, height: 4060 })
    expect(layout('Abigail Wiryawan')).toEqual({
      name: { lines: ['Abigail', 'Wiryawan'], size: 128, x: 1384, baselines: [1406, 1649.2] },
      box: { x: 864, y: 1793, side: 1039, border: 32 },
      qr: { x: 974, y: 1903, module: 39 },
      id: { label: 'ID: ', value: 'KZTR-4821', size: 65, baseline: 2930 },
    })
  })
  it('nama satu baris diletakkan lebih ke tengah', () => {
    expect(layout('Yemima').name).toMatchObject({ lines: ['Yemima'], baselines: [1496] })
  })
  it('paling banyak dua baris, dan kata pendek digabung', () => {
    expect(layout('Maria Magdalena Kusumaningtyas').name.lines).toEqual(['Maria', 'Magdalena'])
    expect(layout('Al Bo Citra Dewi').name.lines).toEqual(['Al', 'Bo'])
    expect(layoutCard({ id: 'KZTR-4821', name: 'Al Bo Citra Dewi' }, (value, size) => (value.length * size) / 2).name.lines).toEqual(['Al Bo', 'Citra'])
  })
  it('kata yang terlalu panjang dikecilkan supaya tidak mengenai gambar', () => {
    const { lines, size } = layout('Kusumaningtyaswardhani').name
    expect(size).toBeLessThan(128)
    expect(measure(lines[0]!, size)).toBeCloseTo(WIDEST)
  })
  it('huruf beraksen ditulis tanpa aksen karena font kartu tidak punya hurufnya', () => {
    expect(plainName('  José  D’Angelo ')).toBe("Jose D'Angelo")
  })
  it('nama berkasnya ID dan nama, tanpa tanda yang dilarang Windows', () => {
    expect(fileName({ id: 'KZTR-4821', name: 'Abigail "Abi" W/S' })).toBe('KZTR-4821 - Abigail _Abi_ W_S.png')
  })
  it('gambarnya membawa ukuran cetak 75 x 110 mm', () => {
    const bytes = Buffer.from(PRINT_SIZE)
    expect(bytes.readUInt32BE(17)).toBe(crc32(bytes.subarray(4, 17)))
    const perMeter = bytes.readUInt32BE(8)
    expect([Math.round((CARD.width / perMeter) * 1000), Math.round((CARD.height / perMeter) * 1000)]).toEqual([75, 110])
  })
})

describe('AB-7 QR di kartu', () => {
  /** Seperti di kartu: ruang kosong dua kotak, lalu bingkai hitam. */
  const EDGE = 3
  const image = (matrix: Matrix, module: number, spoil = (_x: number, _y: number) => false) => {
    const side = (matrix.length + (EDGE + 4) * 2) * module
    const data = new Uint8ClampedArray(side * side * 4).fill(255)
    for (let y = 0; y < side; y += 1)
      for (let x = 0; x < side; x += 1) {
        const [column, row] = [Math.floor(x / module) - EDGE - 4, Math.floor(y / module) - EDGE - 4]
        const last = matrix.length + 2
        const frame = [column, row].some((at) => at === -EDGE || at === last) && [column, row].every((at) => at >= -EDGE && at <= last)
        if (frame || (matrix[row]?.[column] && !spoil(column, row))) data.fill(0, (y * side + x) * 4, (y * side + x) * 4 + 3)
      }
    return { data, width: side, height: side, colorSpace: 'srgb' } as ImageData
  }
  it('isinya hanya ID, dan selalu berukuran 21 x 21 kotak', async () => {
    for (const id of ['KZTR-4821', 'AAAA-0000', 'WWWW-9999', 'NSHJ-9226']) {
      const matrix = await qrMatrix(id)
      expect([matrix.length, matrix[0]!.length]).toEqual([21, 21])
      expect(await readCodes(image(matrix, 6))).toEqual([id])
    }
  })
  it('tetap terbaca walaupun sebagian tergores', async () => {
    const matrix = await qrMatrix('KZTR-4821')
    expect(await readCodes(image(matrix, 6, (x, y) => x >= 11 && x <= 14 && y >= 10 && y <= 17))).toEqual(['KZTR-4821'])
  })
  it('polanya dipilih seperti pustaka qrcode di Python, jadi kartu cetak ulang sama dengan kartu lamanya', async () => {
    // Pola yang dipilih terbaca di tiga kotak keterangan format, sesudah dibuka dengan kunci 101.
    const mask = (matrix: Matrix) => ([2, 3, 4].reduce((bits, x) => bits * 2 + Number(matrix[8]![x]), 0) ^ 0b101)
    const ids = ['KZTR-4821', 'AAAA-0001', 'AAAA-0002', 'WWWW-9999']
    expect(await Promise.all(ids.map(async (id) => mask(await qrMatrix(id))))).toEqual([5, 6, 5, 1])
  })
})
