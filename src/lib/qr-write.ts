// Pembuat QR untuk kartu. Dipisah dari pembaca QR dan hanya diunduh saat kartu dibuka atau dicetak.
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer'
import wasmUrl from 'zxing-wasm/writer/zxing_writer.wasm?url'

export type Matrix = boolean[][]

export const prepareWriter = (options: Parameters<typeof prepareZXingModule>[0] = {
  overrides: { locateFile: (file: string, folder: string) => (file.endsWith('.wasm') ? wasmUrl : folder + file) },
}) => prepareZXingModule(options)

async function write(id: string, mask: number): Promise<Matrix> {
  const { symbol, error } = await writeBarcode(id, { format: 'QRCode', options: `ecLevel=H,dataMask=${mask}` })
  if (error) throw new Error(error)
  return Array.from({ length: symbol.height }, (_, y) => Array.from({ length: symbol.width }, (_, x) => symbol.data[y * symbol.width + x] === 0))
}

/**
 * Nilai satu pola menurut pustaka qrcode di Python, semakin kecil semakin baik. Pustaka itu menilai sebelum kotak keterangan format
 * diisi, jadi kotak itu dianggap putih.
 */
function penalty(matrix: Matrix) {
  const size = matrix.length
  const info = (y: number, x: number) => (y === 8 && x !== 6 && (x <= 8 || x >= size - 8)) || (x === 8 && y !== 6 && (y <= 8 || y >= size - 8))
  const rows = matrix.map((row, y) => row.map((dark, x) => dark && !info(y, x)))
  const columns = rows.map((_, x) => rows.map((row) => row[x]!))
  let points = 0
  for (const line of [...rows, ...columns]) {
    const cells = line.map(Number).join('')
    for (const [run] of cells.matchAll(/0{5,}|1{5,}/g)) points += run.length - 2
    for (let i = 0; i <= size - 11; i += 1) if (['10111010000', '00001011101'].includes(cells.slice(i, i + 11))) points += 40
  }
  for (let y = 1; y < size; y += 1)
    for (let x = 1; x < size; x += 1) if (rows[y]![x] === rows[y - 1]![x] && rows[y]![x] === rows[y]![x - 1] && rows[y]![x] === rows[y - 1]![x - 1]) points += 3
  const dark = rows.flat().filter(Boolean).length / size ** 2
  return points + Math.trunc(Math.abs(dark * 100 - 50) / 5) * 10
}

/**
 * AB-7: isinya hanya ID anak. ID anak muat di QR terkecil (21 x 21 kotak) dengan koreksi kesalahan tertinggi,
 * jadi kartu yang tergores atau kotor sebagian tetap terbaca. KR-8: polanya sama dengan kartu yang sudah beredar.
 */
export async function qrMatrix(id: string): Promise<Matrix> {
  const patterns = await Promise.all(Array.from({ length: 8 }, (_, mask) => write(id, mask)))
  const points = patterns.map(penalty)
  return patterns[points.indexOf(Math.min(...points))]!
}
