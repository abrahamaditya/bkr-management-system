import { addDays } from './calendar'
import type { Roster, RosterBlock, RosterDay, RosterPerson, RosterRow } from '../data/api'

export type Problem = { type: 'leave' | 'inactive' } | { type: 'clash'; service: string; time: string }
export interface Assigned {
  /** Null untuk nama di luar daftar pembina. */
  helperId: string | null
  name: string
  problems: Problem[]
}
export interface Candidate {
  person: RosterPerson
  /** Tugas ini ada di daftar tugas yang bisa ia isi. */
  fits: boolean
  /** JD-4: berapa kali melayani bulan ini. */
  times: number
  /** Tugas lainnya di ibadah dan tanggal yang sama. */
  here: string[]
  problems: Problem[]
}

/** NT-3: doa persiapan setengah jam sebelum ibadah. */
export const PRAYER_MINUTES = 30
export function prayerTime(time: string) {
  const [hour, minute] = time.split(':').map(Number) as [number, number]
  const at = (hour * 60 + minute - PRAYER_MINUTES + 1440) % 1440
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}
/** Hari Minggu terdekat, termasuk hari ini. */
export const comingSunday = (today: string) => addDays(today, (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7)

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
/** JD-3: jarak antaribadah di MDL dua jam, jadi yang mulainya berselisih kurang dari 90 menit pasti bertabrakan. */
export const overlaps = (a: string, b: string) => Math.abs(minutes(a) - minutes(b)) < 90

/** JD-6: hari khusus punya daftar ibadah sendiri. */
export const blocksOn = (roster: Roster, day: RosterDay) =>
  roster.blocks.filter((block) => block.specialDate === (day.special ? day.day : null))

export const sectionsOf = (rows: RosterRow[]) => {
  const sections: { name: string; rows: RosterRow[] }[] = []
  for (const row of rows) {
    const last = sections.at(-1)
    if (last?.name === row.section) last.rows.push(row)
    else sections.push({ name: row.section, rows: [row] })
  }
  return sections
}

export type Board = ReturnType<typeof createBoard>

/** Jadwal satu bulan yang siap dibaca per tugas dan per orang. */
export function createBoard(roster: Roster) {
  const people = new Map(roster.people.map((person) => [person.id, person]))
  const leaves = new Map(roster.days.map((day) => [day.day, new Set(day.leaves)]))
  const place = new Map(roster.blocks.flatMap((block) => block.rows.map((row) => [row.id, { block, row }] as const)))
  const cells = new Map<string, Roster['entries']>()
  /** Tanggal dan pembina, ke semua tugasnya hari itu. */
  const work = new Map<string, { block: RosterBlock; row: RosterRow }[]>()
  const served = new Map<string, Set<string>>()
  for (const entry of roster.entries) {
    const at = place.get(entry.rowId)
    if (!at) continue
    const cell = `${entry.day} ${entry.rowId}`
    cells.set(cell, [...(cells.get(cell) ?? []), entry])
    if (!entry.helperId) continue
    const key = `${entry.day} ${entry.helperId}`
    work.set(key, [...(work.get(key) ?? []), at])
    served.set(entry.helperId, (served.get(entry.helperId) ?? new Set()).add(`${entry.day} ${at.block.id}`))
  }

  function problemsOf(helperId: string, block: RosterBlock, day: string): Problem[] {
    const problems: Problem[] = []
    if (leaves.get(day)?.has(helperId)) problems.push({ type: 'leave' })
    if (people.get(helperId)?.active === false) problems.push({ type: 'inactive' })
    const others = new Map((work.get(`${day} ${helperId}`) ?? []).map((item) => [item.block.id, item.block]))
    for (const other of others.values())
      if (other.id !== block.id && overlaps(other.time, block.time)) problems.push({ type: 'clash', service: other.name, time: other.time })
    return problems
  }

  const assigned = (block: RosterBlock, row: RosterRow, day: string): Assigned[] =>
    (cells.get(`${day} ${row.id}`) ?? []).map((entry) => ({
      helperId: entry.helperId,
      name: entry.otherName ?? people.get(entry.helperId!)?.name ?? '',
      problems: entry.helperId ? problemsOf(entry.helperId, block, day) : [],
    }))

  return {
    assigned,
    /** Tugas yang belum ada namanya. */
    open: (block: RosterBlock, day: string) => block.rows.filter((row) => !row.removed && !cells.has(`${day} ${row.id}`)).length,
    /** Yang paling cocok di atas: bisa mengisi tugasnya, tidak bermasalah, satu pasukan, lalu yang paling jarang melayani bulan ini. */
    candidates(block: RosterBlock, row: RosterRow, day: string): Candidate[] {
      const here = new Set(assigned(block, row, day).map((item) => item.helperId))
      const team = (person: RosterPerson) => (block.team !== null && person.teams.includes(block.team) ? 0 : 1)
      return roster.people
        .filter((person) => person.active || here.has(person.id))
        .map((person) => ({
          person,
          fits: row.duty !== null && person.duties.includes(row.duty),
          times: served.get(person.id)?.size ?? 0,
          here: (work.get(`${day} ${person.id}`) ?? []).filter((item) => item.block.id === block.id && item.row.id !== row.id).map((item) => item.row.name),
          problems: problemsOf(person.id, block, day),
        }))
        .sort(
          (a, b) =>
            Number(b.fits) - Number(a.fits) ||
            Number(a.problems.length > 0) - Number(b.problems.length > 0) ||
            team(a.person) - team(b.person) ||
            a.times - b.times ||
            a.person.name.localeCompare(b.person.name, 'id'),
        )
    },
    nameOf: (helperId: string) => people.get(helperId)?.name ?? '',
  }
}

export interface RosterCell {
  day: RosterDay
  block: RosterBlock
  row: RosterRow
  items: Assigned[]
}
/** Semua tugas sebulan, untuk dicari dan difilter. */
export const cellsOf = (roster: Roster, board: Board): RosterCell[] =>
  roster.days.flatMap((day) =>
    blocksOn(roster, day).flatMap((block) =>
      block.rows
        .map((row) => ({ day, block, row, items: board.assigned(block, row, day.day) }))
        .filter(({ row, items }) => !row.removed || items.length > 0),
    ),
  )
export const cellMatches = ({ row, items }: RosterCell, query: string) =>
  [row.name, ...items.map((item) => item.name)].some((name) => name.toLowerCase().includes(query.toLowerCase()))
