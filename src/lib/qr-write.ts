// Pembuat QR untuk kartu. Dipisah dari pembaca QR dan hanya diunduh saat kartu dibuka atau dicetak.
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer'
import wasmUrl from 'zxing-wasm/writer/zxing_writer.wasm?url'

export type Matrix = boolean[][]

export const prepareWriter = (options: Parameters<typeof prepareZXingModule>[0] = {
  overrides: { locateFile: (file: string, folder: string) => (file.endsWith('.wasm') ? wasmUrl : folder + file) },
}) => prepareZXingModule(options)

/**
 * AB-7: isinya hanya ID anak. ID anak muat di QR terkecil (21 x 21 kotak) dengan koreksi kesalahan tertinggi,
 * jadi kartu yang tergores atau kotor sebagian tetap terbaca.
 */
export async function qrMatrix(id: string): Promise<Matrix> {
  const { symbol, error } = await writeBarcode(id, { format: 'QRCode', options: 'ecLevel=H' })
  if (error) throw new Error(error)
  return Array.from({ length: symbol.height }, (_, y) => Array.from({ length: symbol.width }, (_, x) => symbol.data[y * symbol.width + x] === 0))
}
