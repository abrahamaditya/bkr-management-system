// Pembaca QR yang sama untuk semua HP. Berkasnya ikut terpasang bersama aplikasi, jadi jalan tanpa internet.
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

const OPTIONS: ReaderOptions = { formats: ['QRCode'], tryInvert: false, maxNumberOfSymbols: 4 }

export const prepareReader = () =>
  prepareZXingModule({
    overrides: { locateFile: (file: string, folder: string) => (file.endsWith('.wasm') ? wasmUrl : folder + file) },
    fireImmediately: true,
  })

export const readCodes = async (image: ImageData) =>
  (await readBarcodes(image, OPTIONS)).filter((code) => code.isValid).map((code) => code.text)
