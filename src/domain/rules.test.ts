import { describe, expect, it } from 'vitest'
import { ageOn, ageRangeOf } from './age'
import { attendanceWindow, serviceStatus } from './attendance'
import type { KidSummary } from '../data/api'
import { applyFilters, cleanValue, describeValue, type Filters } from './filter'
import { isKidId, kidIdFromQr, matchesSearch, NO_GROUP, similarKids } from './kid'
import { kidFields, kidSorts } from './lists'
import { applyChange, attendanceCategory, gemarPoints, NO_POINTS, rankKids } from './points'
import { attendancePercent, axisTicks, monthRange, timesRanges, trendChange, trendLine, whatsappNumber } from './report'
import { searchPattern, splitMatches } from './search'
import { SERVICE_PRESETS } from './service'
import { formatClock, jakartaDate, toInstant } from './time'

const service = { date: '2026-12-27', time: '09:30' }
const at = (time: string) => toInstant('2026-12-27', time)

describe('AN-4 umur dari tanggal lahir', () => {
  it('bertambah tepat di hari ulang tahun', () => {
    expect(ageOn('2018-12-28', '2026-12-27')?.years).toBe(7)
    expect(ageOn('2018-12-27', '2026-12-27')?.years).toBe(8)
  })
  it('menghitung bulan untuk bayi', () => {
    expect(ageOn('2026-04-27', '2026-12-27')).toEqual({ years: 0, months: 8 })
  })
  it('menangani lahir 29 Februari', () => {
    expect(ageOn('2020-02-29', '2026-02-28')?.years).toBe(5)
    expect(ageOn('2020-02-29', '2026-03-01')?.years).toBe(6)
  })
  it.each([null, undefined, '', '-', '2026-13-01', '2025-02-30', '2027-01-01'])(
    'tidak menebak umur dari %s',
    (value) => expect(ageOn(value, '2026-12-27')).toBeNull(),
  )
  it('memasukkan anak ke satu rentang umur', () => {
    expect(ageRangeOf('2023-12-27', '2026-12-27')).toBe('0-3')
    expect(ageRangeOf('2022-12-27', '2026-12-27')).toBe('4-6')
    expect(ageRangeOf('2010-01-01', '2026-12-27')).toBe('13+')
    expect(ageRangeOf(null, '2026-12-27')).toBeNull()
  })
})

describe('AN-7 dan AN-10 data anak', () => {
  const kid = { id: 'ABCD-1234', name: 'Nadia Putri' }
  it('mengenali bentuk ID', () => {
    expect(isKidId('ABCD-1234')).toBe(true)
    expect(isKidId('abcd-1234')).toBe(false)
    expect(isKidId('https://contoh.id/ABCD-1234')).toBe(false)
    expect(kidIdFromQr(' abcd-1234\n')).toBe('ABCD-1234')
  })
  it('mencari sebagian nama atau ID tanpa membedakan huruf besar', () => {
    expect(matchesSearch(kid, ' PUTRI ')).toBe(true)
    expect(matchesSearch(kid, 'cd-12')).toBe(true)
    expect(matchesSearch(kid, 'budi')).toBe(false)
  })
})

describe('AB-1 dan HI-2 waktu absen', () => {
  it('dibuka 09.00 dan ditutup 11.15 untuk kegiatan 09.30', () => {
    const { opensAt, closesAt } = attendanceWindow(service)
    expect([formatClock(opensAt), formatClock(closesAt)]).toEqual(['09.00', '11.15'])
  })
  it.each([
    ['08:59', 'upcoming'],
    ['09:00', 'upcoming'],
    ['09:01', 'live'],
    ['11:14', 'live'],
    ['11:15', 'ended'],
  ] as const)('pukul %s berstatus %s', (time, status) => {
    expect(serviceStatus(service, at(time))).toBe(status)
  })
})

describe('HI-4 hari ini memakai waktu Jakarta', () => {
  it('sudah berganti hari walaupun UTC belum', () => {
    expect(jakartaDate(new Date('2026-12-26T17:30:00Z'))).toBe('2026-12-27')
  })
})

describe('PO poin', () => {
  it('PO-2 memilih kategori dari nama kegiatan', () => {
    expect(attendanceCategory('Menara Doa')).toBe('menaraDoa')
    expect(attendanceCategory('Menara Doa Gabungan')).toBe('menaraDoa')
    expect(attendanceCategory('Ibadah Anak Pagi')).toBe('kehadiran')
  })
  it('PO-7 dan PO-8 nilai GEMAR', () => {
    expect((['Sangat Rajin', 'Rajin', 'Kadang', 'Jarang', 'Tidak pernah'] as const).map(gemarPoints)).toEqual([
      360, 300, 150, 100, 0,
    ])
    expect(gemarPoints(null)).toBe(0)
  })
})

describe('AN-11, AN-12, dan AN-16 daftar anak', () => {
  const base: KidSummary = {
    id: '', name: '', birthDate: null, groupName: null, oneTime: false, cardPrinted: false, cardDelivered: false, completeness: 'lengkap', attended: 0, points: 0,
    missing: [], registered: '2026-01-04', last: null, present: 0, possible: 0, gemar: null,
  }
  const kids: KidSummary[] = [
    { ...base, id: 'CCCC-0001', name: 'Budi', birthDate: '2018-03-01', attended: 2, points: 50, groupName: 'Love', oneTime: true, last: '2026-12-20', present: 2, possible: 8, gemar: 'Rajin' },
    { ...base, id: 'AAAA-0002', name: 'andi', birthDate: '2021-03-01', attended: 9, points: 20, cardPrinted: true, last: '2026-11-01', present: 8, possible: 8 },
    { ...base, id: 'BBBB-0003', name: 'Citra', attended: 2, points: 90, cardPrinted: true, cardDelivered: true, missing: ['birth_date', 'mobile'], completeness: 'kurang', registered: '2026-12-01' },
  ]
  const fields = kidFields('2026-12-27', { groups: true, points: true, cards: true }, [{ kidId: 'CCCC-0001', helperId: 'k1', helperName: 'Kakak Satu' }])
  const names = (values: Filters) => applyFilters(kids, fields, values).map((kid) => kid.name)
  it.each([
    ['nama', ['andi', 'Budi', 'Citra']],
    ['id', ['andi', 'Citra', 'Budi']],
    ['hadir', ['andi', 'Budi', 'Citra']],
    ['hadir-sedikit', ['Budi', 'Citra', 'andi']],
    ['poin', ['Citra', 'Budi', 'andi']],
    ['persen', ['andi', 'Budi', 'Citra']],
    ['terakhir', ['Budi', 'andi', 'Citra']],
    ['termuda', ['andi', 'Budi', 'Citra']],
    ['tertua', ['Budi', 'andi', 'Citra']],
    ['terdaftar', ['Citra', 'andi', 'Budi']],
  ])('urut menurut %s', (sort, expected) => expect([...kids].sort(kidSorts(true).find((item) => item.id === sort)!.compare).map((kid) => kid.name)).toEqual(expected))
  it.each<[Filters, string[]]>([
    [{ umur: ['7-9'] }, ['Budi']],
    [{ umur: ['7-9', 'kosong'] }, ['Budi', 'Citra']],
    [{ 'umur-tepat': ['5..8'] }, ['Budi', 'andi']],
    [{ bulan: ['3'] }, ['Budi', 'andi']],
    [{ status: ['sekali'] }, ['Budi']],
    [{ status: ['tetap'] }, ['andi', 'Citra']],
    [{ grup: ['Love'] }, ['Budi']],
    [{ grup: [NO_GROUP] }, ['andi', 'Citra']],
    [{ kartu: ['belum-dicetak'] }, ['Budi']],
    [{ kartu: ['belum-diambil'] }, ['andi']],
    [{ kartu: ['sudah-diambil'] }, ['Citra']],
    [{ data: ['kurang'] }, ['Citra']],
    [{ kosong: ['mobile'] }, ['Citra']],
    [{ hadir: ['3..'] }, ['andi']],
    [{ persen: ['..50'] }, ['Budi']],
    [{ pernah: ['tidak'] }, ['Citra']],
    [{ terakhir: ['2026-12-01..'] }, ['Budi']],
    [{ terdaftar: ['2026-12-01..2026-12-31'] }, ['Citra']],
    [{ gemar: ['Rajin'] }, ['Budi']],
    [{ poin: ['60..'] }, ['Citra']],
    [{ gembala: ['k1'] }, ['Budi']],
    [{ gembala: ['kosong'] }, ['andi', 'Citra']],
    [{ bulan: ['3'], grup: ['Love'] }, ['Budi']],
  ])('filter %j', (values, expected) => expect(names(values)).toEqual(expected))
  it('isi alamat halaman yang tidak dikenal diabaikan', () => {
    const [age, exact] = fields
    expect(cleanValue(age!, ['7-9', 'ngawur'])).toEqual(['7-9'])
    expect(cleanValue(exact!, ['abc..8'])).toEqual(['..8'])
    expect(cleanValue(exact!, ['abc'])).toEqual([])
  })
  it('filter yang dipakai disebutkan lengkap dengan satuannya', () => {
    const say = (key: string, value: string[]) => describeValue(fields.find((field) => field.key === key)!, value)
    expect(say('umur', ['7-9', 'kosong'])).toBe('7-9 tahun, Umur belum diisi')
    expect(say('persen', ['..50'])).toBe('sampai 50%')
    expect(say('hadir', ['3..'])).toBe('mulai 3 kali')
    expect(say('terdaftar', ['2026-12-01..2026-12-31'])).toBe('1 Des 2026 sampai 31 Des 2026')
  })
})

describe('AN-8 nama mirip', () => {
  const kids = ['Kezia Gunardi', 'Samuel Hendrawan', 'José Lim'].map((name, i) => ({ id: `AAAA-000${i}`, name }))
  it.each([
    ['kezia gunardi', ['Kezia Gunardi']],
    ['Kezia Gunadi', ['Kezia Gunardi']],
    ['Gunardi Kezia', ['Kezia Gunardi']],
    ['Kezia', ['Kezia Gunardi']],
    ['Kezia Gunardi Putri', ['Kezia Gunardi']],
    ['Jose Lim', ['José Lim']],
    ['Kezia Hartono', []],
    ['Ke', []],
    ['', []],
  ])('%s', (name, expected) => expect(similarKids(name, kids).map((kid) => kid.name)).toEqual(expected))
  it('tidak menunjuk dirinya sendiri', () => expect(similarKids('Kezia Gunardi', kids, 'AAAA-0000')).toEqual([]))
})

describe('KG-3 jam otomatis MDL', () => {
  it('sesuai jadwal ibadah', () => {
    expect(Object.fromEntries(SERVICE_PRESETS.mdl.map(({ name, time }) => [name, time]))).toEqual({
      'Ibadah Reguler I': '07:30',
      'Ibadah Reguler II': '09:30',
      'English Service II': '09:30',
      'Ibadah Reguler III': '11:30',
      'English Service III': '11:30',
      'Ibadah Reguler IV': '13:30',
      'Ibadah Reguler V': '16:30',
      'Ibadah Reguler VI': '18:30',
      'Menara Doa': null,
    })
  })
  it('Arcadia mengisi jam sendiri', () => expect(SERVICE_PRESETS.arcadia.every(({ time }) => time === null)).toBe(true))
})

describe('PO-6, PO-7, dan PO-9 angka yang langsung tampil', () => {
  it('berhenti di nol dan totalnya jumlah enam kategori', () => {
    let row = applyChange(NO_POINTS, { category: 'hafalan', delta: -10 })
    expect(row).toEqual(NO_POINTS)
    for (const category of ['kehadiran', 'menaraDoa', 'hafalan', 'jiwaBaru', 'aktivitas'] as const) row = applyChange(row, { category, delta: 10 })
    row = applyChange(row, { gemar: 'Rajin' })
    expect(row).toMatchObject({ hafalan: 10, gemar: 'Rajin', total: 350 })
    expect(applyChange(row, { gemar: 'Tidak pernah' }).total).toBe(50)
    expect(applyChange(row, { gemar: null })).toMatchObject({ gemar: null, total: 50 })
  })
})

describe('PO-11 peringkat poin', () => {
  const ranks = (...points: number[]) =>
    rankKids(points.map((value, i) => ({ name: `Anak ${'ABCDEFG'[i]}`, points: value }))).map(({ rank, kid }) => [rank, kid.name, kid.points])
  it('poin sama mendapat peringkat sama, lalu dilewati', () => {
    expect(ranks(50, 90, 50, 10)).toEqual([[1, 'Anak B', 90], [2, 'Anak A', 50], [2, 'Anak C', 50], [4, 'Anak D', 10]])
    expect(ranks(30, 30, 30, 30).map(([rank]) => rank)).toEqual([1, 1, 1, 1])
  })
  it('anak tanpa poin tidak diberi peringkat', () => {
    expect(ranks(0, 20, 0)).toEqual([[1, 'Anak B', 20]])
    expect(ranks(0)).toEqual([])
  })
})

describe('Laporan', () => {
  it.each([
    [0, [0, 1]],
    [3, [0, 1, 2, 3]],
    [7, [0, 2, 4, 6, 8]],
    [40, [0, 10, 20, 30, 40]],
    [41, [0, 20, 40, 60]],
    [130, [0, 50, 100, 150]],
  ])('sumbu untuk angka tertinggi %i', (highest, ticks) => expect(axisTicks(highest)).toEqual(ticks))
  it.each([
    [3, 8, 37.5],
    [182, 365, 49.9],
    [1, 2, 50],
    [0, 4, 0],
    [0, 0, null],
  ])('FU-2 persen hadir %i dari %i', (present, possible, percent) => expect(attendancePercent(present, possible)).toBe(percent))
  it('rentang bulan, termasuk Februari tahun kabisat', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  it.each([
    ['081234567890', '6281234567890'],
    ['6281234567890', '6281234567890'],
    ['81234567890', '6281234567890'],
    ['02155123456', null],
    ['0812', null],
    ['', null],
    [null, null],
  ])('FU-4 nomor WhatsApp dari %s', (mobile, expected) => expect(whatsappNumber(mobile)).toBe(expected))
})

describe('LP-9 rentang kali hadir', () => {
  it('setiap kali hadir masuk tepat satu rentang', () => {
    expect(timesRanges(0)).toEqual([])
    expect(timesRanges(3)).toEqual([[1, 1], [2, 2], [3, 3]])
    expect(timesRanges(21)).toEqual([[1, 4], [5, 10], [11, 20], [21, 30]])
    for (const highest of [10, 11, 20, 56])
      for (let times = 1; times <= highest; times++) expect(timesRanges(highest).filter(([from, to]) => times >= from && times <= to), `${times} dari ${highest}`).toHaveLength(1)
  })
})

describe('Garis tren', () => {
  const weeks = ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']
  it('naik, turun, dan datar', () => {
    expect(trendLine(weeks, [10, 12, 14, 16])!.map(Math.round)).toEqual([10, 16])
    expect(trendLine(weeks, [8, 8, 8, 8])).toEqual([8, 8])
    // Tidak pernah di bawah nol.
    expect(trendLine(weeks, [9, 1, 0, 0])![1]).toBe(0)
  })
  it('tidak digambar kalau titiknya terlalu sedikit', () => expect(trendLine(weeks.slice(1), [1, 2, 3])).toBeNull())
  it('LP-13 persennya dari awal sampai akhir garis', () => {
    expect(trendChange([40, 30])).toEqual({ way: 'down', percent: 25 })
    expect(trendChange([10, 16])).toEqual({ way: 'up', percent: 60 })
    expect(trendChange([200, 200.4])).toEqual({ way: 'flat', percent: 0 })
    expect(trendChange([9, 0])).toEqual({ way: 'down', percent: 100 })
    // Mulai dari hampir nol: persennya tidak bisa dihitung atau tidak ada artinya.
    expect(trendChange([0, 12])).toEqual({ way: 'up', percent: null })
    expect(trendChange([0.4, 0])).toEqual({ way: 'down', percent: null })
    expect(trendChange([0, 0])).toEqual({ way: 'flat', percent: 0 })
  })
})

describe('AN-10 potongan yang cocok ditandai di hasil pencarian', () => {
  const parts = (value: string, query: string) => splitMatches(value, searchPattern(query)!)
  it('huruf besar kecil disamakan, dan tulisan aslinya tidak berubah', () => {
    expect(parts('Jonas Nasution', 'nas ')).toEqual(['Jo', 'nas', ' ', 'Nas', 'ution'])
    expect(parts('Budi', 'nas')).toEqual(['Budi'])
  })
  it('tanda baca dicari apa adanya, dan kolom kosong tidak menandai apa pun', () => {
    expect(parts("Ma'ruf (Aan) A.", '(aan)')).toEqual(["Ma'ruf ", '(Aan)', ' A.'])
    expect(parts('Aan', '.')).toEqual(['Aan'])
    expect(parts('A-B/C', '-b/')).toEqual(['A', '-B/', 'C'])
    expect(searchPattern('  ')).toBeNull()
  })
})
