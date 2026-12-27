// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const arcadia = __BRANCH__ === 'arcadia'
const SCOPE = arcadia ? '2025-26' : '2026'
let t: TestDatabase
beforeEach(async () => {
  t = await openDatabase(__BRANCH__)
  // Minggu malam, setelah semua absen ditutup.
  await clock('2026-12-20 21:00+07')
}, 60_000)

const clock = (time: string) =>
  t.db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '${time}' $$`)
const call = async <T,>(sql: string, params: unknown[] = [], who: Who = 'pembina') => (await t.one<{ r: T }>(who, `select ${sql} as r`, params)).r
const kid = async (name: string, created: string, more = '') => {
  const id = await t.addKid(name)
  await t.db.query(`update public.kids set created_at = $1 ${more && `, ${more}`} where id = $2`, [`${created} 12:00+07`, id])
  return id
}
async function service(name: string, date: string, time: string, present: string[] = []) {
  const { rows } = await t.db.query<{ id: string }>('insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id', [name, date, time])
  for (const id of present)
    await t.db.query(`insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, 'Manual', $3)`, [rows[0]!.id, id, `${date} ${time}+07`])
  return rows[0]!.id
}
interface Report {
  months: string[]
  through: string | null
  services: number
  days: number
  attendance: number
  kids: number
  average: number
  new_kids: number
  weeks: { first: string; last: string; kids: number }[]
  by_name: { name: string; held: number; attendance: number; average: number }[]
  registered: { month: string; kids: number }[]
}
const report = (from: string | null = null, to: string | null = null, who: Who = 'pembina', scope = SCOPE) =>
  call<Report>('public.attendance_report($1, $2, $3)', [scope, from, to], who)

describe('Laporan kehadiran', () => {
  it('LP-1 dan LP-4 anak yang hadir di dua kegiatan sehari atau seminggu dihitung sekali', async () => {
    const [a, b, c] = [await kid('Andi', '2026-11-02'), await kid('Budi', '2026-12-01'), await kid('Citra', '2026-12-05')]
    await service('Ibadah Pagi', '2026-11-29', '09:00', [a])
    await service('Menara Doa', '2026-12-16', '18:00', [a, b])
    await service('Ibadah Pagi', '2026-12-20', '09:00', [a, b, c])
    await service('Ibadah Sore', '2026-12-20', '17:00', [a])
    expect(await report()).toEqual({
      months: ['2026-12', '2026-11'],
      names: ['Ibadah Pagi', 'Ibadah Sore', 'Menara Doa'],
      through: '2026-12-20',
      services: 4,
      days: 3,
      attendance: 7,
      kids: 3,
      average: 2,
      new_kids: 3,
      // Rabu dan Minggu berada di minggu yang sama.
      weeks: [{ first: '2026-11-29', last: '2026-11-29', kids: 1 }, { first: '2026-12-16', last: '2026-12-20', kids: 3 }],
      by_name: [
        { name: 'Ibadah Pagi', held: 2, attendance: 4, average: 2 },
        { name: 'Menara Doa', held: 1, attendance: 2, average: 2 },
        { name: 'Ibadah Sore', held: 1, attendance: 1, average: 1 },
      ],
      registered: [{ month: '2026-11', kids: 1 }, { month: '2026-12', kids: 2 }],
    })
    expect(await report('2026-11-01', '2026-11-30')).toMatchObject({
      months: ['2026-12', '2026-11'], through: '2026-11-29', services: 1, attendance: 1, new_kids: 1, registered: [{ month: '2026-11', kids: 1 }],
    })
  })
  it('LP-6 rentang tanggal dan nama kegiatan bisa dipilih bersamaan', async () => {
    const [a, b] = [await kid('Andi', '2026-11-02'), await kid('Budi', '2026-11-02')]
    await service('Ibadah Pagi', '2026-11-29', '09:00', [a])
    await service('Ibadah Pagi', '2026-12-13', '09:00', [a])
    await service('Menara Doa', '2026-12-13', '18:00', [a, b])
    const only = (fn: string, names: string[] | null) => call<unknown>(`public.${fn}($1, '2026-12-01', '2026-12-15', $2)`, [SCOPE, names])
    expect(await only('attendance_report', ['Ibadah Pagi'])).toMatchObject({ services: 1, attendance: 1, kids: 1, names: ['Ibadah Pagi', 'Menara Doa'] })
    expect(await only('attendance_report', null)).toMatchObject({ services: 2, attendance: 3, kids: 2 })
    expect(((await only('kid_days_report', ['Ibadah Pagi'])) as { present: number; possible: number }[]).map((row) => [row.present, row.possible]).sort()).toEqual([[0, 1], [1, 1]])
  })
  it('LP-2 satu tanggal dihitung setelah semua absennya ditutup', async () => {
    const a = await kid('Andi', '2026-12-01')
    await service('Ibadah Pagi', '2026-12-13', '09:00', [a])
    await service('Ibadah Pagi', '2026-12-20', '09:00', [a])
    await service('Ibadah Sore', '2026-12-20', '17:00', [a])
    await service('Ibadah Natal', '2026-12-25', '09:00')
    for (const [time, through] of [['12:00', '2026-12-13'], ['18:44', '2026-12-13'], ['18:45', '2026-12-20']] as const) {
      await clock(`2026-12-20 ${time}+07`)
      expect((await report()).through, time).toBe(through)
    }
  })
  it('bulan tanpa anak baru tetap ada, dan rentang tanpa kegiatan berisi nol', async () => {
    await kid('Andi', '2026-10-05')
    await service('Ibadah Pagi', '2026-10-04', '09:00')
    await service('Ibadah Pagi', '2026-12-06', '09:00')
    expect((await report()).registered).toEqual([{ month: '2026-10', kids: 1 }, { month: '2026-11', kids: 0 }, { month: '2026-12', kids: 0 }])
    expect(await report(null, null, 'pembina', '1999')).toMatchObject({ months: [], through: null, services: 0, average: 0, new_kids: 0, weeks: [], registered: [] })
  })
  it('LP-3 hari ibadah dihitung sejak anak didaftarkan', async () => {
    const [a, b, c] = [await kid('Andi', '2026-01-01'), await kid('Budi', '2026-12-10'), await kid('Citra', '2026-12-18')]
    await service('Ibadah Pagi', '2026-12-06', '09:00', [a, c])
    await service('Ibadah Pagi', '2026-12-13', '09:00', [a])
    await service('Ibadah Sore', '2026-12-13', '17:00', [a])
    await service('Ibadah Pagi', '2026-12-20', '09:00', [b])
    const rows = await call<{ id: string; present: number; possible: number }[]>('public.kid_days_report($1)', [SCOPE])
    expect(Object.fromEntries(rows.map((row) => [row.id, [row.present, row.possible]]))).toEqual({ [a]: [2, 3], [b]: [1, 2], [c]: [1, 2] })
  })
  it('hanya petugas yang mendapat isinya', async () => {
    const a = await kid('Andi', '2026-12-01', 'card_printed = true')
    await service('Ibadah Pagi', '2026-12-13', '09:00', [a])
    expect(await report(null, null, 'stranger')).toMatchObject({ services: 0, attendance: 0, new_kids: 0 })
    expect(await call('public.kid_days_report($1)', [SCOPE], 'stranger')).toEqual([])
    expect(await call('public.points_report($1)', [SCOPE], 'stranger')).toMatchObject({ total: 0, kids: 0, gemar: [], groups: [] })
    expect(await call('public.follow_up($1)', [SCOPE], 'stranger')).toMatchObject({ never: [], rare: [], cards: [] })
    for (const fn of ['attendance_report', 'kid_days_report', 'points_report', 'follow_up'])
      await expect(t.as('anon', `select public.${fn}('${SCOPE}')`), fn).rejects.toThrow(/permission denied/)
  })
})

describe('Follow Up', () => {
  interface Entry { name: string; mobile: string | null; present: number; possible: number; last: string | null }
  const followUp = async () => {
    const data = await call<Record<'never' | 'rare' | 'cards', Entry[]>>('public.follow_up($1)', [SCOPE])
    return { data, names: Object.fromEntries((['never', 'rare', 'cards'] as const).map((key) => [key, data[key].map((entry) => entry.name)])) }
  }
  it('FU-1 dan FU-2 belum pernah hadir, di bawah 50%, dan kartu belum diambil', async () => {
    const never = await kid('Belum Pernah', '2026-01-01', `mobile = '0812000111'`)
    const half = await kid('Pas Separuh', '2026-01-01', 'card_printed = true')
    await t.db.exec(`with batch as (insert into public.card_batches (number, printed_at) values (4, '2026-10-01') returning id)
      insert into public.card_prints (batch_id, kid_id) select id, '${half}' from batch`)
    const rare = await kid('Jarang', '2026-01-01', 'card_printed = true, card_delivered = true')
    const rarest = await kid('Lebih Jarang', '2026-01-01')
    await kid('Baru Daftar', '2026-12-20')
    const latest = await kid('Daftar Setelah Ibadah', '2026-12-21')
    await service('Ibadah Pagi', '2026-11-29', '09:00', [half, rare])
    await service('Ibadah Pagi', '2026-12-06', '09:00', [half, rare, rarest])
    await service('Ibadah Pagi', '2026-12-13', '09:00', [half])
    await service('Ibadah Pagi', '2026-12-13', '11:00', [half])
    await service('Ibadah Pagi', '2026-12-14', '09:00')
    await service('Ibadah Pagi', '2026-12-15', '09:00')
    await service('Ibadah Pagi', '2026-12-20', '09:00')

    const { data, names } = await followUp()
    expect(names).toEqual({ never: ['Baru Daftar', 'Belum Pernah'], rare: ['Lebih Jarang', 'Jarang'], cards: ['Pas Separuh'] })
    expect(data.never[1]).toMatchObject({ id: never, mobile: '0812000111', present: 0, possible: 6, last: null })
    expect(data.rare[1]).toMatchObject({ present: 2, possible: 6, last: '2026-12-06', batch: null })
    expect(data.cards[0]).toMatchObject({ batch: 4 })
    expect(latest).toBeTruthy()
  })
  it('anak yang pertama kali hadir hari ini tidak lagi disebut belum pernah hadir', async () => {
    const a = await kid('Andi', '2026-12-01')
    await service('Ibadah Pagi', '2026-12-13', '09:00')
    await clock('2026-12-20 09:10+07')
    await service('Ibadah Pagi', '2026-12-20', '09:00', [a])
    expect((await followUp()).names).toMatchObject({ never: [], rare: ['Andi'] })
  })
  it.skipIf(arcadia)('FU-3 dihitung per tahun, dengan tanggal hadir terakhir dari tahun mana pun', async () => {
    const a = await kid('Andi', '2025-01-01')
    await service('Ibadah Pagi', '2025-12-21', '09:00', [a])
    await service('Ibadah Pagi', '2026-01-04', '09:00')
    expect((await followUp()).data.never).toMatchObject([{ name: 'Andi', present: 0, possible: 1, last: '2025-12-21' }])
  })
})

describe.runIf(arcadia)('Laporan poin', () => {
  it('jumlah semua kategori sama dengan total, anak tanpa catatan poin ikut dihitung', async () => {
    const [a, b] = [await kid('Andi', '2026-12-01', `group_name = 'Love'`), await kid('Budi', '2026-12-01', `group_name = 'Love'`)]
    await kid('Citra', '2026-12-01')
    for (const category of ['kehadiran', 'menara_doa', 'hafalan', 'jiwa_baru', 'aktivitas', 'hafalan'])
      await t.as('pembina', 'select public.adjust_points($1, $2, $3, 10)', [a, SCOPE, category])
    await t.as('pembina', `select public.set_gemar($1, $2, 'Rajin')`, [a, SCOPE])
    await t.as('pembina', `select public.set_gemar($1, $2, 'Tidak pernah')`, [b, SCOPE])
    const points = await call<{ gemar: unknown[]; groups: unknown[] }>('public.points_report($1)', [SCOPE])
    expect(points).toMatchObject({
      total: 360, kids: 1, categories: { kehadiran: 10, menara_doa: 10, hafalan: 20, jiwa_baru: 10, aktivitas: 10, gemar: 300 },
    })
    expect(points.gemar).toEqual(expect.arrayContaining([{ value: 'Rajin', kids: 1 }, { value: 'Tidak pernah', kids: 1 }, { value: null, kids: 1 }]))
    expect(points.groups).toEqual(expect.arrayContaining([{ name: 'Love', kids: 2, average: 180 }, { name: null, kids: 1, average: 0 }]))
  })
})
