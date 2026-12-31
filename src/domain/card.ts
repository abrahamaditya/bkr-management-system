/**
 * KR-8: tata letak kartu dalam piksel. Semua angkanya diambil dari generate_badge.py, skrip yang dipakai mencetak batch 1 sampai 6,
 * jadi kartu dari aplikasi sama dengan kartu yang sudah beredar. Desainnya 937 titik per inci, dan dicetak 75 x 110 mm.
 */
export const CARD = { width: 2768, height: 4060 }

/** top adalah puncak ruang huruf, dan ascent jaraknya ke garis dasar. */
const NAME = { size: 128, ascent: 174, top: 1232, single: 90, step: 128 * 1.9, wrap: 530 }
/** Nama yang lebih lebar dari ini mengenai gambar di tepi kartu. */
export const WIDEST = 1728
const QR = { top: 1825, border: 32, quiet: 2, modules: 21, module: 39 }
const ID = { size: 65, ascent: 63, gap: 35 }

export interface CardLayout {
  name: { lines: string[]; size: number; x: number; baselines: number[] }
  /** Kotak putih berbingkai, dan tepi QR di dalamnya. */
  box: { x: number; y: number; side: number; border: number }
  qr: { x: number; y: number; module: number }
  id: { label: string; value: string; size: number; baseline: number }
}
/** Lebar teks dalam piksel untuk ukuran huruf tertentu. */
export type Measure = (text: string, size: number) => number

/** Font kartu hanya punya huruf Latin tanpa aksen. */
export const plainName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim()

/** Paling banyak dua baris. Hurufnya besar, jadi biasanya satu kata per baris, dan kata sesudahnya tidak ditulis. */
export function nameLines(name: string, measure: Measure) {
  let first = ''
  for (const word of plainName(name).split(' ')) {
    if (first && measure(`${first} ${word} `, NAME.size) > NAME.wrap) return [first, word]
    first = `${first} ${word}`.trim()
  }
  return [first]
}

export function layoutCard(kid: { id: string; name: string }, measure: Measure): CardLayout {
  const lines = nameLines(kid.name, measure)
  const widest = Math.max(...lines.map((line) => measure(line, NAME.size)))
  const top = NAME.top + (lines.length === 1 ? NAME.single : 0) + NAME.ascent
  const side = (QR.modules + QR.quiet * 2) * QR.module + QR.border * 2
  const box = { x: (CARD.width - side - 1) / 2, y: QR.top - QR.border, side, border: QR.border }
  const inset = QR.border + QR.quiet * QR.module
  return {
    name: { lines, size: NAME.size * Math.min(1, WIDEST / widest), x: CARD.width / 2, baselines: lines.map((_, i) => top + i * NAME.step) },
    box,
    qr: { x: box.x + inset, y: box.y + inset, module: QR.module },
    id: { label: 'ID: ', value: kid.id, size: ID.size, baseline: box.y + side + ID.gap + ID.ascent },
  }
}
