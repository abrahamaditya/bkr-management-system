// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { beforeAll, describe, expect, it } from 'vitest'
import { prepareZXingModule } from 'zxing-wasm/reader'
import { CARD, layoutCard, LETTER, PAPER_IDS, PAPERS, plainName, sheetCount, sheetOf } from '../domain/card'
import { readCodes } from '../lib/qr'
import { prepareWriter, qrMatrix, type Matrix } from '../lib/qr-write'
import { cardsPdf, runs } from './cards'

const binary = (name: string) => {
  const file = readFileSync(createRequire(import.meta.url).resolve(name))
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
}
beforeAll(async () => {
  await prepareWriter({ overrides: { wasmBinary: binary('zxing-wasm/writer/zxing_writer.wasm') }, fireImmediately: true })
  await prepareZXingModule({ overrides: { wasmBinary: binary('zxing-wasm/reader/zxing_reader.wasm') }, fireImmediately: true })
})
const assets = { badge: new Uint8Array(readFileSync('src/assets/kartu.jpg')), font: new Uint8Array(readFileSync('src/assets/neat-chalk.ttf')) }
/** Kira-kira selebar huruf font kartu. */
const measure = (value: string, size: number) => value.length * size * 1.1

describe('KR-8 tata letak kartu', () => {
  it.each(PAPER_IDS)('kertas %s memuat kartu utuh berukuran 75 x 110 mm', (id) => {
    const { columns, rows, left, top } = sheetOf(id)
    expect(CARD).toEqual({ width: 75, height: 110 })
    expect(left).toBeGreaterThanOrEqual(0)
    expect(left * 2 + columns * 75).toBeCloseTo(PAPERS[id].width)
    expect(top * 2 + rows * 110).toBeCloseTo(PAPERS[id].height)
    // Garis 100 mm dan keterangannya butuh 16 mm di bawah kartu.
    if (id !== 'kartu') expect(top).toBeGreaterThan(16)
  })
  it('jumlah kartu per lembar', () => {
    expect(PAPER_IDS.map((id) => sheetOf(id).perSheet)).toEqual([4, 16, 1])
    expect([sheetCount(4, 'a4'), sheetCount(5, 'a4'), sheetCount(17, 'a3-plus'), sheetCount(3, 'kartu')]).toEqual([1, 2, 2, 3])
  })
  it.each(['Al', 'Abigail Wiryawan', 'Maria Magdalena Kusumaningtyas', 'Bartholomeus Christoforus Adinugroho Wicaksono Hadikusumo', 'Kusumaningtyaswardhanipranata'])('nama "%s" utuh dan tidak menabrak QR', (name) => {
    const { name: shown, box } = layoutCard({ id: 'KZTR-4821', name }, measure)
    expect(shown.lines.join(' ')).toBe(name)
    for (const line of shown.lines) expect(measure(line, shown.size)).toBeLessThanOrEqual(46)
    // Tulisan "Hello my name is" berakhir di 32,3 mm.
    expect(shown.baselines[0]! - LETTER.above * shown.size).toBeGreaterThan(33)
    expect(shown.baselines.at(-1)! + LETTER.below * shown.size).toBeLessThan(box.y - 0.5)
    for (const [i, baseline] of shown.baselines.entries()) if (i > 0) expect(baseline - shown.baselines[i - 1]!).toBeGreaterThan((LETTER.above + LETTER.below) * shown.size)
  })
  it('QR punya ruang kosong empat kotak di setiap sisi, dan ID-nya di bawah QR', () => {
    const { box, qr, id } = layoutCard({ id: 'KZTR-4821', name: 'Andi' }, measure)
    expect(qr.x - box.x - box.border).toBeCloseTo(4 * qr.module)
    expect(box.x + box.side - box.border - (qr.x + 21 * qr.module)).toBeCloseTo(4 * qr.module)
    expect(box.x * 2 + box.side).toBeCloseTo(75)
    expect(id).toMatchObject({ value: 'KZTR-4821' })
    // Tulisan melengkung di desainnya mulai dari 85 mm.
    expect(id.baseline).toBeLessThan(84)
  })
  it('huruf beraksen ditulis tanpa aksen karena font kartu tidak punya hurufnya', () => {
    expect(plainName('  José  D’Angelo ')).toBe("Jose D'Angelo")
  })
})

describe('AB-7 QR di kartu', () => {
  const image = (matrix: Matrix, module: number, spoil = (_x: number, _y: number) => false) => {
    const side = (matrix.length + 8) * module
    const data = new Uint8ClampedArray(side * side * 4).fill(255)
    for (let y = 0; y < side; y += 1)
      for (let x = 0; x < side; x += 1) {
        const [column, row] = [Math.floor(x / module) - 4, Math.floor(y / module) - 4]
        if (matrix[row]?.[column] && !spoil(column, row)) data.fill(0, (y * side + x) * 4, (y * side + x) * 4 + 3)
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
  it('kotak yang bersebelahan digambar sekali', () => {
    expect(runs([true, true, false, true, false, false, true])).toEqual([[0, 2], [3, 1], [6, 1]])
  })
})

describe('KR-3 PDF batch', () => {
  const kids = Array.from({ length: 5 }, (_, i) => ({ id: `AAAA-000${i}`, name: `Anak ${i}` }))
  const read = async (blob: Blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1')
  it.each([['a4', 2, 210, 297], ['a3-plus', 1, 329, 483], ['kartu', 5, 75, 110]] as const)('%s: %i halaman berukuran %i x %i mm', async (paper, pages, width, height) => {
    const pdf = await read(await cardsPdf('Batch 1', kids, paper, assets))
    const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((match) => [Number(match[1]) / 72 * 25.4, Number(match[2]) / 72 * 25.4])
    expect(boxes).toHaveLength(pages)
    for (const [w, h] of boxes) {
      expect(w).toBeCloseTo(width, 1)
      expect(h).toBeCloseTo(height, 1)
    }
    expect(pdf).toMatch(/\/PrintScaling \/None/)
    // Latar kartu 380 KB hanya disimpan sekali.
    expect(pdf.match(/\/Filter \/DCTDecode/g)).toHaveLength(1)
    expect(pdf.length).toBeLessThan(600_000)
  })
})
