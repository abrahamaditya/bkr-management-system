import { describe, expect, it } from 'vitest'
import type { Roster } from '../data/api'
import { rosterTable, rosterText } from '../report/roster'
import { addDays, shiftMonth } from './calendar'
import { blocksOn, comingSunday, createBoard, overlaps, sectionsOf } from './roster'

const person = (id: string, duties: string[] = [], teams: string[] = [], active = true) => ({ id, name: id, duties, teams, active })
const row = (id: string, duty: string | null = null, section = 'PW') => ({ id, section, name: id, note: null, duty, removed: false })
const day = (date: string, extra = {}) => ({ day: date, special: false, title: null, dressCode: null, note: null, leaves: [] as string[], ...extra })
const block = (id: string, time: string, rows: ReturnType<typeof row>[], extra = {}) => ({ id, name: id, time, team: null as string | null, specialDate: null as string | null, removed: false, rows, ...extra })
const entry = (rowId: string, helperId: string | null, date = '2026-12-06', otherName: string | null = null) => ({ rowId, day: date, helperId, otherName })

const roster: Roster = {
  publishedAt: null,
  days: [day('2026-12-06', { leaves: ['Danu'], dressCode: 'Biru' }), day('2026-12-13', { special: true, title: 'Natal' }), day('2026-12-20', { note: 'Datang lebih awal' })],
  blocks: [
    block('Reguler I', '07:30', [row('WL 1', 'WL'), row('WL 2', 'WL'), row('Usher', 'Usher', 'Ibadah')], { team: 'Pasukan 1' }),
    block('Reguler II', '09:30', [row('WL-2', 'WL')]),
    block('English II', '09:30', [row('WL-E', 'WL')]),
    block('Natal 1', '09:00', [row('WL-N', 'WL')], { specialDate: '2026-12-13' }),
  ],
  entries: [
    entry('WL 1', 'Bagas'), entry('WL 1', null, '2026-12-06', 'anak'), entry('Usher', 'Bagas'),
    entry('WL-2', 'Bagas'), entry('WL-2', 'Citra'), entry('WL-E', 'Citra'), entry('WL 2', 'Danu'), entry('WL 1', 'Elsa', '2026-12-20'),
  ],
  people: [person('Bagas', ['WL'], ['Pasukan 1']), person('Citra', ['WL']), person('Danu', ['WL'], ['Pasukan 1']), person('Elsa', ['WL'], ['Pasukan 1'], false), person('Fani', ['WL'], ['Pasukan 1']), person('Gita')],
}
const board = createBoard(roster)
const [one, two, english, natal] = roster.blocks as [Roster['blocks'][0], Roster['blocks'][0], Roster['blocks'][0], Roster['blocks'][0]]

describe('Tanggal jadwal', () => {
  it('bulan dan hari Minggu dihitung benar di pergantian tahun', () => {
    expect([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)]).toEqual(['2027-01', '2026-12'])
    expect([comingSunday('2026-12-27'), comingSunday('2026-12-28'), comingSunday('2027-01-02')]).toEqual(['2026-12-27', '2027-01-03', '2027-01-03'])
    expect(addDays('2027-01-03', -7)).toBe('2026-12-27')
  })
  it('JD-6 hari khusus memakai ibadahnya sendiri', () => {
    expect(roster.days.map((item) => blocksOn(roster, item).map((b) => b.name))).toEqual([['Reguler I', 'Reguler II', 'English II'], ['Natal 1'], ['Reguler I', 'Reguler II', 'English II']])
  })
})

describe('Peringatan', () => {
  it('JD-3 bertabrakan kalau jam mulainya berselisih kurang dari 90 menit', () => {
    expect([overlaps('09:30', '09:30'), overlaps('09:30', '10:30'), overlaps('09:30', '11:00'), overlaps('11:30', '09:30')]).toEqual([true, true, false, false])
  })
  it('JD-3 satu orang di dua ibadah di jam yang sama diberi tanda di kedua ibadah', () => {
    expect(board.assigned(two, two.rows[0]!, '2026-12-06')).toEqual([
      { helperId: 'Bagas', name: 'Bagas', problems: [] },
      { helperId: 'Citra', name: 'Citra', problems: [{ type: 'clash', service: 'English II', time: '09:30' }] },
    ])
    expect(board.assigned(english, english.rows[0]!, '2026-12-06')[0]!.problems).toEqual([{ type: 'clash', service: 'Reguler II', time: '09:30' }])
  })
  it('JD-3 dua tugas di ibadah yang sama dan melayani di jam lain tidak diberi tanda', () => {
    expect(board.assigned(one, one.rows[0]!, '2026-12-06').map((item) => item.problems)).toEqual([[], []])
  })
  it('JD-7 yang izin dan yang tidak aktif diberi tanda', () => {
    expect(board.assigned(one, one.rows[1]!, '2026-12-06')[0]!.problems).toEqual([{ type: 'leave' }])
    expect(board.assigned(one, one.rows[0]!, '2026-12-20')[0]!.problems).toEqual([{ type: 'inactive' }])
  })
  it('jumlah tugas yang belum diisi', () => {
    expect([board.open(one, '2026-12-06'), board.open(one, '2026-12-20'), board.open(natal, '2026-12-13')]).toEqual([0, 2, 1])
  })
})

describe('Memilih petugas', () => {
  it('JD-4 yang bisa mengisi, tidak bermasalah, satu pasukan, dan paling jarang melayani ada di atas', () => {
    const list = board.candidates(one, one.rows[0]!, '2026-12-06')
    expect(list.map((item) => item.person.name)).toEqual(['Fani', 'Bagas', 'Citra', 'Danu', 'Gita'])
    expect(list.map((item) => item.fits)).toEqual([true, true, true, true, false])
  })
  it('JD-4 menghitung per ibadah, dan menyebut tugas lain di ibadah yang sama', () => {
    const bagas = board.candidates(one, one.rows[0]!, '2026-12-06').find((item) => item.person.name === 'Bagas')!
    expect(bagas).toMatchObject({ times: 2, here: ['Usher'] })
  })
  it('PB-3 yang tidak aktif hanya muncul kalau sudah tercatat', () => {
    const has = (date: string) => board.candidates(one, one.rows[0]!, date).some((item) => item.person.name === 'Elsa')
    expect([has('2026-12-06'), has('2026-12-20')]).toEqual([false, true])
  })
})

describe('Yang dibagikan', () => {
  it('teks satu tanggal berisi semua ibadah, dan tugas kosong diberi tanda hubung', () => {
    expect(rosterText(roster, board, roster.days[0]!).split('\n')).toEqual([
      '*Jadwal Pelayanan Anak*', 'Minggu, 6 Desember 2026', 'Dress code: Biru', '',
      '*Reguler I, 07.30*', 'WL 1: Bagas, anak', 'WL 2: Danu', 'Usher: Bagas', '',
      '*Reguler II, 09.30*', 'WL-2: Bagas, Citra', '',
      '*English II, 09.30*', 'WL-E: Citra',
    ])
    expect(rosterText(roster, board, roster.days[1]!)).toContain('Natal, Minggu, 13 Desember 2026')
  })
  it('gambar satu ibadah berisi semua tanggal biasa, dengan catatan untuk hari khusus', () => {
    const table = rosterTable(roster, board, one, '2026-12')
    expect(table).toMatchObject({ service: 'Reguler I, 07.30', month: 'Desember 2026', footnotes: ['Datang lebih awal', '13 Desember 2026 memakai jadwal Natal.'] })
    expect(table.columns).toEqual([{ date: '6 Desember', dressCode: 'Biru' }, { date: '20 Desember', dressCode: null }])
    expect(table.sections.map((section) => [section.name, section.rows.map((item) => item.cells)])).toEqual([
      ['PW', [['Bagas, anak', 'Elsa'], ['Danu', '']]],
      ['Ibadah', [['Bagas', '']]],
    ])
  })
  it('gambar hari khusus hanya berisi tanggal itu', () => {
    expect(rosterTable(roster, board, natal, '2026-12')).toMatchObject({ month: 'Natal, 13 Desember 2026', columns: [{ date: '13 Desember' }] })
  })
  it('tugas yang dihapus hanya ikut kalau masih ada namanya', () => {
    const gone = { ...one, rows: one.rows.map((item) => ({ ...item, removed: true })) }
    expect(rosterTable(roster, board, gone, '2026-12').sections.flatMap((section) => section.rows.map((item) => item.name))).toEqual(['WL 1', 'WL 2', 'Usher'])
    expect(rosterTable({ ...roster, entries: [] }, createBoard({ ...roster, entries: [] }), gone, '2026-12').sections).toEqual([])
  })
  it('bagian yang sama digabung', () => {
    expect(sectionsOf(one.rows).map((section) => section.name)).toEqual(['PW', 'Ibadah'])
  })
})
