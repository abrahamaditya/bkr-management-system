/** Semua ukuran dalam milimeter. Ukuran kartu diambil dari file desain badge aslinya. */
export const CARD = { width: 75, height: 110 }

export const PAPERS = {
  a4: { width: 210, height: 297 },
  'a3-plus': { width: 329, height: 483 },
  /** Satu kartu per halaman, untuk percetakan kartu. */
  kartu: CARD,
} as const
export type PaperId = keyof typeof PAPERS
export const PAPER_IDS = Object.keys(PAPERS) as PaperId[]

/** Ruang di tepi kertas untuk garis potong. Printer juga tidak bisa mencetak sampai tepi. */
const EDGE = 10

export interface Sheet {
  columns: number
  rows: number
  perSheet: number
  left: number
  top: number
}
export function sheetOf(id: PaperId): Sheet {
  const paper = PAPERS[id]
  if (id === 'kartu') return { columns: 1, rows: 1, perSheet: 1, left: 0, top: 0 }
  const columns = Math.floor((paper.width - EDGE * 2) / CARD.width)
  const rows = Math.floor((paper.height - EDGE * 2) / CARD.height)
  return { columns, rows, perSheet: columns * rows, left: (paper.width - columns * CARD.width) / 2, top: (paper.height - rows * CARD.height) / 2 }
}
export const sheetCount = (cards: number, id: PaperId) => Math.ceil(cards / sheetOf(id).perSheet)

export interface CardLayout {
  name: { lines: string[]; size: number; x: number; baselines: number[] }
  /** Kotak putih berbingkai, dan tepi QR di dalamnya. */
  box: { x: number; y: number; side: number; border: number }
  qr: { x: number; y: number; module: number }
  id: { label: string; value: string; size: number; baseline: number }
}

const CENTER = CARD.width / 2
/** Ruang nama ada di antara tulisan "Hello my name is" dan QR. */
const NAME = { width: 46, middle: 40.3, largest: 4.4, smallest: 1.2 }
/** Batas huruf font kartu terhadap garis dasarnya, dalam kelipatan ukuran huruf. Hurufnya jauh lebih tinggi dari font biasa. */
export const LETTER = { above: 1.25, below: 0.35 }
/** Semakin banyak barisnya, semakin kecil hurufnya, supaya semuanya muat di ruang nama. */
const maxLines = (size: number) => (size > 3.6 ? 1 : size > 2.6 ? 2 : 3)
const QR = { top: 47.6, module: 1, modules: 21, quiet: 4, border: 0.7 }

/** Lebar teks dalam milimeter untuk ukuran huruf tertentu. */
export type Measure = (text: string, size: number) => number

/** Font kartu hanya punya huruf Latin tanpa aksen. */
export const plainName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim()

function wrap(name: string, size: number, measure: Measure) {
  const lines: string[] = []
  for (const word of name.split(' ')) {
    const longer = `${lines.at(-1) ?? ''} ${word}`.trim()
    if (lines.length > 0 && measure(longer, size) <= NAME.width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** KR-8: nama panjang diperkecil dan dibagi beberapa baris, tidak pernah terpotong. */
export function layoutCard(kid: { id: string; name: string }, measure: Measure): CardLayout {
  const name = plainName(kid.name)
  let size = NAME.largest
  let lines = wrap(name, size, measure)
  const fits = () => lines.length <= maxLines(size) && lines.every((line) => measure(line, size) <= NAME.width)
  while (!fits() && size > NAME.smallest) {
    size -= 0.1
    lines = wrap(name, size, measure)
  }
  const step = size * 1.65
  const center = NAME.middle + ((LETTER.above - LETTER.below) / 2) * size
  const side = (QR.modules + QR.quiet * 2) * QR.module + QR.border * 2
  const box = { x: CENTER - side / 2, y: QR.top, side, border: QR.border }
  const inset = QR.border + QR.quiet * QR.module
  return {
    name: { lines, size, x: CENTER, baselines: lines.map((_, i) => center + (i - (lines.length - 1) / 2) * step) },
    box,
    qr: { x: box.x + inset, y: box.y + inset, module: QR.module },
    id: { label: 'ID: ', value: kid.id, size: 2.7, baseline: box.y + side + 3.4 },
  }
}
