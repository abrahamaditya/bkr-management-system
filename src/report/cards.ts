import { Zip, ZipPassThrough } from 'fflate'
import badgeUrl from '../assets/kartu.webp'
import valueFontUrl from '../assets/montserrat-extrabold.ttf?url'
import labelFontUrl from '../assets/montserrat-regular.ttf?url'
import nameFontUrl from '../assets/neat-chalk.ttf?url'
import { CARD, layoutCard } from '../domain/card'
import { prepareWriter, qrMatrix } from '../lib/qr-write'
import { text } from '../text/id'

export interface CardKid {
  id: string
  name: string
}
const FONTS = { name: ['Kartu Nama', nameFontUrl], label: ['Kartu Label', labelFontUrl], value: ['Kartu ID', valueFontUrl] } as const
const INK = '#000000'
/** Kartu yang dibuat bersamaan. Satu kartu 11 juta piksel, jadi lebih dari ini berat untuk HP. */
const TOGETHER = 2

let fonts: Promise<unknown> | null = null
const loadFonts = () =>
  (fonts ??= Promise.all(Object.values(FONTS).map(async ([family, url]) => document.fonts.add(await new FontFace(family, `url(${url})`).load()))).catch((error: unknown) => {
    fonts = null
    throw error
  }))

async function loadBadge() {
  const answer = await fetch(badgeUrl)
  if (!answer.ok) throw new Error(`Latar kartu gagal diunduh: ${answer.status}`)
  return createImageBitmap(await answer.blob())
}

/** Potongan pHYs: 36.890 piksel per meter, supaya aplikasi cetak membuka gambarnya di ukuran 75 x 110 mm. */
export const PRINT_SIZE = new Uint8Array([0, 0, 0, 9, 112, 72, 89, 115, 0, 0, 144, 26, 0, 0, 144, 26, 1, 234, 222, 3, 78])
/** Letak potongan pertama setelah kepala berkas PNG. */
const AFTER_HEADER = 33

/** Menyiapkan alat gambarnya sekali, lalu dipakai untuk semua kartu. */
async function openStudio() {
  const [badge] = await Promise.all([loadBadge(), loadFonts(), prepareWriter()])
  const canvas = document.createElement('canvas')
  canvas.width = CARD.width
  canvas.height = CARD.height
  const context = canvas.getContext('2d', { alpha: false })!
  // Jarak antarhuruf bawaan font, sama seperti di generate_badge.py.
  context.fontKerning = 'none'
  const write = (value: string, font: keyof typeof FONTS, size: number, x: number, y: number) => {
    context.font = `${size}px "${FONTS[font][0]}"`
    context.fillText(value, x, y)
  }
  const widthOf = (value: string, font: keyof typeof FONTS, size: number) => {
    context.font = `${size}px "${FONTS[font][0]}"`
    return context.measureText(value).width
  }
  return async (kid: CardKid): Promise<Blob> => {
    const matrix = await qrMatrix(kid.id)
    // Mulai dari sini sampai toBlob tidak boleh ada jeda, karena kanvasnya dipakai bergantian.
    const { name, box, qr, id } = layoutCard(kid, (value, size) => widthOf(value, 'name', size))
    context.drawImage(badge, 0, 0, CARD.width, CARD.height)
    context.fillStyle = INK
    name.lines.forEach((line, i) => write(line, 'name', name.size, name.x - widthOf(line, 'name', name.size) / 2, name.baselines[i]!))

    context.fillRect(box.x, box.y, box.side, box.side)
    context.fillStyle = '#ffffff'
    context.fillRect(box.x + box.border, box.y + box.border, box.side - box.border * 2, box.side - box.border * 2)
    context.fillStyle = INK
    matrix.forEach((row, y) => row.forEach((dark, x) => dark && context.fillRect(qr.x + x * qr.module, qr.y + y * qr.module, qr.module, qr.module)))

    const label = widthOf(id.label, 'label', id.size)
    const start = (CARD.width - label - widthOf(id.value, 'value', id.size)) / 2
    write(id.label, 'label', id.size, start, id.baseline)
    write(id.value, 'value', id.size, start + label, id.baseline)

    const picture = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gambar kartu gagal dibuat'))), 'image/png'))
    return new Blob([picture.slice(0, AFTER_HEADER), PRINT_SIZE, picture.slice(AFTER_HEADER)], { type: 'image/png' })
  }
}

/** KR-8. Satu kartu siap cetak, juga untuk dilihat di layar atau dikirim lewat WhatsApp. */
export const cardPicture = async (kid: CardKid): Promise<Blob> => (await openStudio())(kid)

/** KR-3 dan KR-8. Kartu semua anak di satu batch, satu gambar per anak. */
export async function cardsZip(kids: CardKid[], onDone: (cards: number) => void): Promise<Blob> {
  const draw = await openStudio()
  const parts: Blob[] = []
  let failure: Error | null = null
  const zip = new Zip((error, chunk) => {
    failure ??= error
    if (!error) parts.push(new Blob([chunk as BlobPart]))
  })
  for (let i = 0; i < kids.length; i += TOGETHER) {
    const group = kids.slice(i, i + TOGETHER)
    const pictures = await Promise.all(group.map(async (kid) => new Uint8Array(await (await draw(kid)).arrayBuffer())))
    // PNG sudah ringkas, jadi hanya digabung.
    for (const [n, kid] of group.entries()) {
      const file = new ZipPassThrough(fileName(kid))
      zip.add(file)
      file.push(pictures[n]!, true)
    }
    onDone(i + group.length)
  }
  zip.end()
  if (failure) throw failure
  return new Blob(parts, { type: 'application/zip' })
}

/** Tanda yang tidak boleh ada di nama berkas Windows diganti garis bawah. */
export const fileName = ({ id, name }: CardKid) => text.cards.file.card(id, name.replace(/[\\/*?:"<>|]/g, '_'))
