import { jsPDF } from 'jspdf'
import badgeUrl from '../assets/kartu.jpg'
import fontUrl from '../assets/neat-chalk.ttf?url'
import { CARD, layoutCard, PAPERS, sheetCount, sheetOf, type PaperId } from '../domain/card'
import { prepareWriter, qrMatrix } from '../lib/qr-write'
import { text } from '../text/id'

export interface CardKid {
  id: string
  name: string
}
interface CardAssets {
  badge: Uint8Array
  font: Uint8Array
}
const FONT = 'NeatChalk'
const INK = '#000000'
/** Titik (satuan ukuran huruf di PDF) per milimeter. */
const POINTS = 72 / 25.4

async function fetchBytes(url: string) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`Berkas kartu gagal diunduh: ${answer.status}`)
  return new Uint8Array(await answer.arrayBuffer())
}
export async function loadAssets(): Promise<CardAssets> {
  const [badge, font] = await Promise.all([fetchBytes(badgeUrl), fetchBytes(fontUrl), prepareWriter()])
  return { badge, font }
}

function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}

/** KR-8. Dicetak dengan skala 100%, setiap kartu tepat 75 x 110 mm. */
export async function cardsPdf(title: string, kids: CardKid[], paperId: PaperId, assets?: CardAssets): Promise<Blob> {
  const { badge, font } = assets ?? (await loadAssets())
  const paper = PAPERS[paperId]
  const sheet = sheetOf(paperId)
  const sheets = sheetCount(kids.length, paperId)
  const format: [number, number] = [paper.width, paper.height]
  const pdf = new jsPDF({ unit: 'mm', format, compress: true })
  pdf.setProperties({ title })
  // Tanpa ini, beberapa pembaca PDF mengecilkan halaman saat dicetak.
  pdf.viewerPreferences({ PrintScaling: 'None' })
  pdf.addFileToVFS('neat-chalk.ttf', toBase64(font))
  pdf.addFont('neat-chalk.ttf', FONT, 'normal')
  const measure = (value: string, size: number) => pdf.setFont(FONT, 'normal').setFontSize(size * POINTS).getTextWidth(value)

  for (const [i, kid] of kids.entries()) {
    const place = i % sheet.perSheet
    if (place === 0) {
      if (i > 0) pdf.addPage(format)
      if (paperId !== 'kartu') drawSheet(pdf, paperId, text.cards.file.sheet(title, i / sheet.perSheet + 1, sheets))
    }
    const x = sheet.left + (place % sheet.columns) * CARD.width
    const y = sheet.top + Math.floor(place / sheet.columns) * CARD.height
    const card = layoutCard(kid, measure)
    // Gambar latarnya disimpan sekali di dalam berkas walaupun dipakai semua kartu.
    pdf.addImage(badge, 'JPEG', x, y, CARD.width, CARD.height, 'kartu', 'NONE')
    pdf.setTextColor(INK).setFont(FONT, 'normal').setFontSize(card.name.size * POINTS)
    card.name.lines.forEach((line, n) => pdf.text(line, x + card.name.x, y + card.name.baselines[n]!, { align: 'center' }))

    const { box, qr } = card
    pdf.setFillColor(INK).rect(x + box.x, y + box.y, box.side, box.side, 'F')
    pdf.setFillColor('#ffffff').rect(x + box.x + box.border, y + box.y + box.border, box.side - box.border * 2, box.side - box.border * 2, 'F')
    // Digambar sebagai satu bentuk, supaya tidak ada garis tipis di antara kotaknya.
    pdf.setFillColor(INK)
    for (const [row, cells] of (await qrMatrix(kid.id)).entries())
      for (const [from, length] of runs(cells)) pdf.rect(x + qr.x + from * qr.module, y + qr.y + row * qr.module, length * qr.module, qr.module, null)
    pdf.fill()

    pdf.setFontSize(card.id.size * POINTS)
    const label = pdf.setFont('helvetica', 'normal').getTextWidth(card.id.label)
    const value = pdf.setFont('helvetica', 'bold').getTextWidth(card.id.value)
    const start = x + (CARD.width - label - value) / 2
    pdf.setFont('helvetica', 'normal').text(card.id.label, start, y + card.id.baseline)
    pdf.setFont('helvetica', 'bold').text(card.id.value, start + label, y + card.id.baseline)
  }
  return pdf.output('blob')
}

/** Kotak hitam yang bersebelahan dalam satu baris: [mulai, panjang]. */
export function runs(cells: boolean[]) {
  const found: [number, number][] = []
  cells.forEach((dark, i) => {
    if (!dark) return
    if (cells[i - 1]) found.at(-1)![1] += 1
    else found.push([i, 1])
  })
  return found
}

/** Garis potong di luar kartu, dan garis 100 mm untuk memeriksa skala cetaknya. */
function drawSheet(pdf: jsPDF, paperId: PaperId, title: string) {
  const { columns, rows, left, top } = sheetOf(paperId)
  const right = left + columns * CARD.width
  const bottom = top + rows * CARD.height
  const middle = PAPERS[paperId].width / 2
  pdf.setDrawColor(INK).setLineWidth(0.15)
  for (let i = 0; i <= columns; i += 1) {
    const x = left + i * CARD.width
    pdf.line(x, top - 7, x, top - 2).line(x, bottom + 2, x, bottom + 7)
  }
  for (let i = 0; i <= rows; i += 1) {
    const y = top + i * CARD.height
    pdf.line(left - 7, y, left - 2, y).line(right + 2, y, right + 7, y)
  }
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(INK)
  pdf.text(title, middle, top - 9, { align: 'center' })
  const y = bottom + 11
  pdf.line(middle - 50, y, middle + 50, y).line(middle - 50, y - 1.5, middle - 50, y + 1.5).line(middle + 50, y - 1.5, middle + 50, y + 1.5)
  pdf.text(text.cards.file.ruler, middle, y + 5.5, { align: 'center' })
}

/** Piksel per milimeter, sekitar 300 titik per inci. */
const SCALE = 12

/** Satu kartu sebagai gambar, untuk dilihat di layar atau dikirim lewat WhatsApp. */
export async function cardPicture(kid: CardKid): Promise<Blob> {
  const { badge, font } = await loadAssets()
  const face = await new FontFace(FONT, font as BufferSource).load()
  document.fonts.add(face)
  const canvas = document.createElement('canvas')
  canvas.width = CARD.width * SCALE
  canvas.height = CARD.height * SCALE
  const context = canvas.getContext('2d')!
  context.drawImage(await createImageBitmap(new Blob([badge as BlobPart], { type: 'image/jpeg' })), 0, 0, canvas.width, canvas.height)
  context.scale(SCALE, SCALE)
  // Browser membulatkan huruf yang sangat kecil, jadi lebarnya diukur di ukuran besar.
  const measure = (value: string, size: number) => {
    context.font = `100px ${FONT}`
    return (context.measureText(value).width * size) / 100
  }
  const card = layoutCard(kid, measure)
  context.fillStyle = INK
  context.textAlign = 'center'
  context.font = `${card.name.size}px ${FONT}`
  card.name.lines.forEach((line, i) => context.fillText(line, card.name.x, card.name.baselines[i]!))

  const { box, qr } = card
  context.fillRect(box.x, box.y, box.side, box.side)
  context.fillStyle = '#ffffff'
  context.fillRect(box.x + box.border, box.y + box.border, box.side - box.border * 2, box.side - box.border * 2)
  context.fillStyle = INK
  for (const [row, cells] of (await qrMatrix(kid.id)).entries())
    for (const [from, length] of runs(cells)) context.fillRect(qr.x + from * qr.module, qr.y + row * qr.module, length * qr.module, qr.module)

  context.font = `700 ${card.id.size}px Helvetica, Arial, sans-serif`
  context.fillText(card.id.label + card.id.value, CARD.width / 2, card.id.baseline)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gambar kartu gagal dibuat'))), 'image/png'))
}
