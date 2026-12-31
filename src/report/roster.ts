import type { Roster, RosterBlock, RosterDay } from '../data/api'
import { blocksOn, sectionsOf, timeOn, type Board } from '../domain/roster'
import { dotted, formatLongDate, formatMediumDate } from '../domain/time'
import { monthTitle, text } from '../text/id'

const namesOf = (board: Board, block: RosterBlock, row: RosterBlock['rows'][number], day: string) =>
  board.assigned(block, row, day).map((item) => item.name).join(', ')

/** Satu tanggal, semua ibadah. Tanda bintang menjadi huruf tebal di WhatsApp. */
export function rosterText(roster: Roster, board: Board, day: RosterDay) {
  const head = [
    `*${text.roster.file.title}*`,
    [day.title, formatLongDate(day.day)].filter(Boolean).join(', '),
    day.dressCode && `${text.roster.dressCode}: ${day.dressCode}`,
  ]
  const blocks = blocksOn(roster, day).map((block) => [
    `*${text.roster.serviceAt(block.name, dotted(block.time))}*`,
    ...block.rows
      .map((row) => ({ row, names: namesOf(board, block, row, day.day) }))
      .filter(({ row, names }) => names || !row.removed)
      .map(({ row, names }) => `${row.name}: ${names || '-'}`),
  ])
  return [head, ...blocks].map((lines) => lines.filter(Boolean).join('\n')).join('\n\n')
}

export interface RosterTable {
  title: string
  service: string
  month: string
  columns: { date: string; dressCode: string | null }[]
  sections: { name: string; rows: { name: string; note: string | null; cells: string[] }[] }[]
  footnotes: string[]
}

/** Satu ibadah selama sebulan, atau satu tanggal kalau ibadahnya milik hari khusus. */
export function rosterTable(roster: Roster, board: Board, shown: RosterBlock, month: string): RosterTable {
  // Yang dikirim bisa memakai jam di satu tanggal, sedangkan tabelnya sebulan.
  const block = { ...shown, time: roster.blocks.find((item) => item.id === shown.id)?.time ?? shown.time }
  const own = roster.days.filter((day) => (block.specialDate ? day.day === block.specialDate : !day.special))
  const days = own.filter((day) => timeOn(roster, block, day.day) !== null)
  // Jam di judulnya jam biasanya. Tanggal yang jamnya berbeda disebut di bawah tabel.
  const usual = (block.specialDate && timeOn(roster, block, block.specialDate)) || block.time
  const rows = block.rows.filter((row) => !row.removed || days.some((day) => namesOf(board, block, row, day.day)))
  return {
    title: text.roster.file.title,
    service: text.roster.serviceAt(block.name, dotted(usual)),
    month: block.specialDate ? [days[0]?.title, formatMediumDate(block.specialDate)].filter(Boolean).join(', ') : monthTitle(month),
    columns: days.map((day) => ({ date: formatMediumDate(day.day).replace(/ \d{4}$/, ''), dressCode: day.dressCode })),
    sections: sectionsOf(rows).map((section) => ({
      name: section.name,
      rows: section.rows.map((row) => ({ name: row.name, note: row.note, cells: days.map((day) => namesOf(board, block, row, day.day)) })),
    })),
    footnotes: block.specialDate ? [] : roster.days.flatMap((day) => {
      const date = formatMediumDate(day.day)
      if (day.special) return [text.roster.file.special(date, day.title ?? text.roster.special)]
      const time = timeOn(roster, block, day.day)
      return time === null ? [text.roster.file.off(date)] : time === usual ? [] : [text.roster.file.time(date, dotted(time))]
    }),
  }
}

const INK = '#26244d'
const MUTED = '#5f5e80'
const LINE = '#e0e3ef'
const BLUE = '#0b5fdb'
const SOFT = '#e2eeff'
const EMPTY = '#fff0c7'
const BODY = 'Nunito, system-ui, sans-serif'
const DISPLAY = '"Baloo 2", Nunito, system-ui, sans-serif'
const MARGIN = 32
const PAD = 12
const TASK = 270
const COLUMN = 168
const SCALE = 2

/** Digambar dua kali: sekali untuk mengukur tingginya, sekali untuk hasilnya. */
export async function rosterPicture(table: RosterTable): Promise<Blob> {
  await Promise.all([document.fonts?.load(`700 16px ${DISPLAY}`), document.fonts?.load(`700 16px ${BODY}`)])
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')!
  // Satu tanggal saja butuh kolom yang lebih lebar, supaya judulnya tetap muat.
  const column = Math.max(COLUMN, 420 / table.columns.length)
  const width = MARGIN * 2 + TASK + column * table.columns.length
  const height = draw(context, table, width, column)
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  context.scale(SCALE, SCALE)
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  draw(context, table, width, column)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gambar jadwal gagal dibuat'))), 'image/png'))
}

function draw(c: CanvasRenderingContext2D, table: RosterTable, width: number, column: number) {
  const left = MARGIN
  const right = width - MARGIN
  let y = MARGIN
  c.textBaseline = 'top'

  const wrap = (value: string, room: number) => {
    const lines: string[] = []
    let line = ''
    for (const word of value.split(' ')) {
      const longer = line ? `${line} ${word}` : word
      if (line && c.measureText(longer).width > room) {
        lines.push(line)
        line = word
      } else line = longer
    }
    return [...lines, line]
  }
  /** Menulis dan mengembalikan tinggi tulisannya. */
  const write = (value: string, x: number, top: number, room: number, font: string, color: string, size: number) => {
    c.font = font
    c.fillStyle = color
    const lines = wrap(value, room)
    lines.forEach((line, i) => c.fillText(line, x, top + i * size * 1.25))
    return lines.length * size * 1.25
  }
  const measure = (value: string, room: number, font: string, size: number) => {
    c.font = font
    return wrap(value, room).length * size * 1.25
  }

  y += write(table.title, left, y, right - left, `700 30px ${DISPLAY}`, INK, 30)
  y += write(table.service, left, y, right - left, `700 24px ${DISPLAY}`, BLUE, 24)
  y += write(table.month, left, y, right - left, `700 18px ${BODY}`, MUTED, 18) + 16

  const dresses = table.columns.some((item) => item.dressCode)
  const head = Math.max(
    ...table.columns.map((item) => 20 * 1.25 + (item.dressCode ? measure(item.dressCode, column - PAD * 2, `600 14px ${BODY}`, 14) : 0)),
  ) + PAD * 2
  c.fillStyle = BLUE
  c.fillRect(left, y, right - left, head)
  write(text.roster.task, left + PAD, y + PAD, TASK - PAD * 2, `700 18px ${DISPLAY}`, '#ffffff', 18)
  if (dresses) write(text.roster.dressCode, left + PAD, y + PAD + 25, TASK - PAD * 2, `600 14px ${BODY}`, '#ffffff', 14)
  table.columns.forEach((item, i) => {
    const x = left + TASK + i * column + PAD
    write(item.date, x, y + PAD, column - PAD * 2, `700 18px ${DISPLAY}`, '#ffffff', 18)
    if (item.dressCode) write(item.dressCode, x, y + PAD + 25, column - PAD * 2, `600 14px ${BODY}`, '#ffffff', 14)
  })
  y += head

  for (const section of table.sections) {
    c.fillStyle = SOFT
    c.fillRect(left, y, right - left, 34)
    write(section.name, left + PAD, y + 7, right - left, `700 17px ${DISPLAY}`, BLUE, 17)
    y += 34
    for (const row of section.rows) {
      const nameFont = `800 16px ${BODY}`
      const noteFont = `500 13px ${BODY}`
      const cellFont = `700 16px ${BODY}`
      const task = measure(row.name, TASK - PAD * 2, nameFont, 16) + (row.note ? measure(row.note, TASK - PAD * 2, noteFont, 13) : 0)
      const cells = row.cells.map((cell) => (cell ? measure(cell, column - PAD * 2, cellFont, 16) : 0))
      const tall = Math.max(task, ...cells) + 14
      row.cells.forEach((cell, i) => {
        const x = left + TASK + i * column
        if (cell) write(cell, x + PAD, y + 7, column - PAD * 2, cellFont, INK, 16)
        else {
          c.fillStyle = EMPTY
          c.fillRect(x + 1, y + 1, column - 2, tall - 2)
        }
      })
      const used = write(row.name, left + PAD, y + 7, TASK - PAD * 2, nameFont, INK, 16)
      if (row.note) write(row.note, left + PAD, y + 7 + used, TASK - PAD * 2, noteFont, MUTED, 13)
      y += tall
      c.fillStyle = LINE
      c.fillRect(left, y - 1, right - left, 1)
    }
  }
  c.fillStyle = LINE
  if (table.footnotes.length > 0) y += 14
  for (const note of table.footnotes)
    for (const line of note.split('\n')) y += write(line, left, y, right - left, `600 15px ${BODY}`, MUTED, 15) + 4
  return Math.ceil(y + MARGIN)
}
