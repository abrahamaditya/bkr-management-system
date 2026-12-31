// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const branch = __BRANCH__
const SUNDAY = '2026-12-06'
const NEXT = '2026-12-20'

let t: TestDatabase
beforeAll(async () => {
  t = await openDatabase(branch)
  await t.db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '2026-12-10 10:00+07' $$;`)
}, 60_000)
beforeEach(async () => {
  // helpers tidak di-truncate, karena akunnya merujuk ke sana dan ikut terhapus.
  await t.db.exec('truncate public.roster_blocks, public.roster_days cascade; delete from public.helpers; truncate public.audit_log, public.roster_months')
  await t.db.exec("truncate public.roster_publications; insert into public.roster_publications (month, published_at) values ('2026-11-01', now()), ('2026-12-01', now()), ('2027-01-01', now())")
  if (branch === 'mdl') await t.db.exec('select private.default_roster()')
})

const addHelper = async (name: string, extra: Record<string, unknown> = {}, who: Who = 'superadmin') => {
  const row = { name, ...extra }
  const keys = Object.keys(row)
  return (
    await t.one<{ id: string }>(who, `insert into public.helpers (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(row))
  ).id
}
const refused = (work: Promise<unknown>, message: string | RegExp) => expect(work).rejects.toThrow(message)

describe('Pembina', () => {
  it('PB-1 superadmin mengelola, pembina hanya melihat, dan akun tanpa peran tidak melihat apa pun', async () => {
    const id = await addHelper('  Bagas   Pratama ', { mobile: '081200011', duties: ['WL', ' WL ', '', 'Usher'], teams: ['Pasukan 1'] })
    const seen = await t.one('pembina', 'select name, mobile, duties, teams, active from public.helpers')
    expect(seen).toEqual({ name: 'Bagas Pratama', mobile: '081200011', duties: ['WL', 'Usher'], teams: ['Pasukan 1'], active: true })
    await refused(addHelper('Citra', {}, 'pembina'), 'row-level security')
    expect((await t.as('pembina', "update public.helpers set name = 'X' returning id")).rows).toEqual([])
    expect((await t.as('pembina', 'delete from public.helpers returning id')).rows).toEqual([])
    expect((await t.as('stranger', 'select * from public.helpers')).rows).toEqual([])
    await refused(t.as('anon', 'select * from public.helpers'), 'permission denied')
    expect((await t.one<{ r: { helper: { name: string } } }>('pembina', 'select public.helper_detail($1) as r', [id])).r.helper.name).toBe('Bagas Pratama')
  })
  it('PB-1 nama panggilan disimpan tanpa "Kak", dan boleh kosong', async () => {
    const id = await addHelper('Bagas Pratama', { nickname: '  kak  Bagus ' })
    const saved = async () => (await t.one<{ nickname: string | null }>('pembina', 'select nickname from public.helpers where id = $1', [id])).nickname
    expect(await saved()).toBe('Bagus')
    expect((await t.one<{ r: { helper: { nickname: string } } }>('pembina', 'select public.helper_detail($1) as r', [id])).r.helper.nickname).toBe('Bagus')
    if (branch === 'mdl')
      expect((await t.one<{ r: { people: { nickname: string }[] } }>('superadmin', "select public.roster_month('2026-12') as r")).r.people.map((person) => person.nickname)).toEqual(['Bagus'])
    await t.as('superadmin', "update public.helpers set nickname = 'Kakak ' where id = $1", [id])
    expect(await saved()).toBeNull()
    await refused(addHelper('Citra', { nickname: 'x'.repeat(31) }), 'nickname')
  })
  it('PB-8 KOM, baptisan, dan COOL hanya terlihat dan diubah Super Admin, status pelayanannya terlihat semua kakak', async () => {
    const id = await addHelper('Bagas Pratama', { standing: 'asisten' })
    const set = (who: Who, ...values: unknown[]) => t.as(who, 'select public.set_helper_faith($1, $2, $3, $4)', [id, ...values])
    if (branch === 'arcadia') return refused(set('superadmin', 'KOM 100', true, 'Youth'), 'jadwal_tidak_tersedia')
    await set('superadmin', 'KOM 100', true, '  COOL   Tangerang ')
    await set('superadmin', 'KOM 200', false, 'Belum')
    for (const who of ['pembina', 'stranger'] as const) {
      await refused(set(who, 'KOM 300', true, null), 'khusus_superadmin')
      expect((await t.as(who, 'select * from public.helper_faith')).rows).toEqual([])
    }
    await refused(t.as('anon', 'select * from public.helper_faith'), 'permission denied')
    await refused(t.as('superadmin', "update public.helper_faith set kom = 'KOM 300'"), 'permission denied')
    const detail = async (who: Who) => (await t.one<{ r: { helper: { standing: string }; faith: unknown } }>(who, 'select public.helper_detail($1) as r', [id])).r
    expect(await detail('superadmin')).toMatchObject({ helper: { standing: 'asisten' }, faith: { kom: 'KOM 200', baptized: false, cool: 'Belum' } })
    expect(await detail('pembina')).toMatchObject({ helper: { standing: 'asisten' }, faith: null })
    await refused(addHelper('Citra', { standing: 'ketua' }), 'standing')
    await t.as('superadmin', 'delete from public.helpers where id = $1', [id])
    expect((await t.db.query('select 1 from public.helper_faith')).rows).toEqual([])
  })
  it('PB-2 nama yang sama ditolak, huruf besar dan spasi tidak dibedakan', async () => {
    await addHelper('Bagas')
    await refused(addHelper(' bagas '), 'helpers_no_duplicate')
  })
  it('PB-5 tanggal lahir tidak boleh di masa depan', () =>
    refused(addHelper('Bagas', { birth_date: '2026-12-11' }), 'tanggal_lahir_di_masa_depan'))
  it('menghapus pembina dicatat', async () => {
    const id = await addHelper('Bagas')
    await t.as('superadmin', 'delete from public.helpers where id = $1', [id])
    expect(await t.one('superadmin', 'select actor_role, action, detail from public.audit_log')).toEqual({
      actor_role: 'superadmin', action: 'pembina_dihapus', detail: { nama: 'Bagas' },
    })
  })
})

interface Month {
  days: { day: string; special: boolean; title: string | null; dress_code: string | null; leaves: string[] }[]
  blocks: { id: string; name: string; time: string; team: string | null; special_date: string | null; rows: { id: string; section: string; name: string; duty: string; removed: boolean }[] }[]
  entries: { row_id: string; day: string; helper_id: string | null; other_name: string | null }[]
  people: Record<string, unknown>[]
}
const month = async (name = '2026-12', who: Who = 'pembina') => (await t.one<{ r: Month }>(who, 'select public.roster_month($1) as r', [name])).r
const run = (sql: string, params: unknown[] = [], who: Who = 'superadmin') => t.as(who, `select ${sql} as r`, params)
const rowOf = (data: Month, block: string, name: string, special: string | null = null) =>
  data.blocks.find((b) => b.name === block && b.special_date === special)!.rows.find((r) => r.name === name)!
const fill = (row: string, day: string, ids: string[], others: string[] = [], who: Who = 'superadmin') =>
  run('public.set_roster_cell($1, $2, $3, $4)', [row, day, ids, others], who)
const cell = (data: Month, row: string, day: string) =>
  data.entries.filter((e) => e.row_id === row && e.day === day).map((e) => e.helper_id ?? e.other_name)

describe.runIf(branch === 'arcadia')('Jadwal di Arcadia', () => {
  it('JD-1 tidak ada, dan tidak bisa dibuat', async () => {
    expect((await month()).blocks).toEqual([])
    await refused(run("public.save_roster_block(null, 'Ibadah', '09:00', null)"), 'jadwal_tidak_tersedia')
  })
})

describe.runIf(branch === 'mdl')('Jadwal pelayanan', () => {
  it('JD-1 format awal sama dengan lembar jadwal: delapan ibadah, setiap hari Minggu', async () => {
    const data = await month('2027-01')
    expect(data.days.map((d) => d.day)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'])
    expect(data.blocks.map((b) => [b.name, b.time, b.rows.length])).toEqual([
      ['Ibadah Reguler I', '07:30', 21],
      ['Ibadah Reguler II', '09:30', 25],
      ['English Service II', '09:30', 10],
      ['Ibadah Reguler III', '11:30', 25],
      ['English Service III', '11:30', 10],
      ['Ibadah Reguler IV', '13:30', 17],
      ['Ibadah Reguler V', '16:30', 20],
      ['Ibadah Reguler VI', '18:30', 8],
    ])
    expect(data.blocks[0]!.rows.map((r) => r.name)).toEqual([
      'Doper', 'Perlengkapan 1', 'Perlengkapan 2', 'Soundman', 'Media', 'Pendoa 1', 'Pendoa 2', 'Usher 1', 'Usher 2', 'Usher 3', 'WL 1', 'WL 2',
      'Singer', 'Pemusik', 'Kelas Kecil', 'Asisten Kelas Kecil 1', 'Asisten Kelas Kecil 2', 'Kelas Besar', 'Asisten Kelas Besar', 'Hitung Persembahan', 'Pencatat Laporan',
    ])
  })
  it('AK-7 pembina melihat jadwal tetapi tidak bisa mengubah apa pun, juga lewat tabelnya langsung', async () => {
    const id = await addHelper('Bagas')
    const data = await month()
    const row = rowOf(data, 'Ibadah Reguler I', 'WL 1').id
    await fill(row, SUNDAY, [id])
    expect(cell(await month(), row, SUNDAY)).toEqual([id])
    const block = data.blocks[0]!.id
    for (const [sql, params] of [
      ['public.set_roster_cell($1, $2, $3, $4)', [row, SUNDAY, [], []]],
      ['public.copy_roster_day($1, $2)', [SUNDAY, NEXT]],
      ["public.save_roster_day($1, null, 'Merah', '{}')", [SUNDAY]],
      ["public.add_special_day($1, 'Natal')", ['2026-12-13']],
      ['public.remove_special_day($1)', ['2026-12-13']],
      ["public.save_roster_block($1, 'X', '10:00', null)", [block]],
      ["public.save_roster_row($1, $2, 'PW', 'X', null, null)", [row, block]],
      ['public.move_roster_row($1, true)', [row]],
      ['public.remove_roster_row($1)', [row]],
      ['public.remove_roster_block($1)', [block]],
      ['public.make_roster($1)', ['2026-12']],
      ["public.save_roster_times($1, '{}')", [SUNDAY]],
    ] as [string, unknown[]][])
      await refused(run(sql, params, 'pembina'), 'khusus_superadmin')
    await refused(t.as('superadmin', 'delete from public.roster_entries'), 'permission denied')
    expect((await month('2026-12', 'stranger')).blocks).toEqual([])
  })
  it('data yang disimpan di HP tidak berisi nomor HP dan tanggal lahir pembina', async () => {
    await addHelper('Bagas', { mobile: '081200011', birth_date: '1999-01-01' })
    expect(Object.keys((await month()).people[0]!).sort()).toEqual(['active', 'duties', 'id', 'name', 'nickname', 'teams'])
  })

  it('JD-2 satu tugas bisa diisi beberapa orang, urutannya tetap, dan boleh nama di luar daftar', async () => {
    const [a, b] = [await addHelper('Bagas'), await addHelper('Citra')]
    const row = rowOf(await month(), 'English Service II', 'WL').id
    await fill(row, SUNDAY, [b, a, b], [' anak ', ''])
    expect(cell(await month(), row, SUNDAY)).toEqual([b, a, 'anak'])
    await fill(row, SUNDAY, [a])
    expect(cell(await month(), row, SUNDAY)).toEqual([a])
    await fill(row, SUNDAY, [])
    expect(cell(await month(), row, SUNDAY)).toEqual([])
  })
  it('JD-1 tanggal selain Minggu ditolak', async () => {
    const row = rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id
    await refused(fill(row, '2026-12-07', []), 'tanggal_jadwal_tidak_cocok')
  })
  it('PB-3 pembina tidak aktif tidak bisa ditambahkan, yang sudah tercatat tetap ada', async () => {
    const [a, b] = [await addHelper('Bagas'), await addHelper('Citra')]
    const row = rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id
    await fill(row, SUNDAY, [a])
    await t.as('superadmin', 'update public.helpers set active = false')
    await refused(fill(row, SUNDAY, [a, b]), 'pembina_tidak_aktif')
    await fill(row, SUNDAY, [a], ['anak'])
    expect(cell(await month(), row, SUNDAY)).toEqual([a, 'anak'])
  })
  it('PB-4 pembina yang pernah dijadwalkan tidak bisa dihapus', async () => {
    const id = await addHelper('Bagas')
    await fill(rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id, SUNDAY, [id])
    await refused(t.as('superadmin', 'delete from public.helpers'), 'roster_entries_helper')
  })

  it('JD-5 menyalin hanya mengisi yang kosong, dan melewati yang izin atau tidak aktif', async () => {
    const [a, b, c, d] = [await addHelper('Bagas'), await addHelper('Citra'), await addHelper('Danu'), await addHelper('Elsa')]
    const data = await month()
    const [one, two, three, four] = ['WL 1', 'WL 2', 'Singer', 'Pemusik'].map((name) => rowOf(data, 'Ibadah Reguler I', name).id) as [string, string, string, string]
    const other = rowOf(data, 'Ibadah Reguler II', 'WL 1').id
    await fill(one, SUNDAY, [a, b], ['anak'])
    await fill(two, SUNDAY, [b])
    await fill(three, SUNDAY, [c])
    await fill(four, SUNDAY, [d])
    await fill(other, SUNDAY, [a])
    await fill(two, NEXT, [a])
    await run('public.save_roster_day($1, null, null, $2)', [NEXT, [c]])
    await t.as('superadmin', "update public.helpers set active = false where name = 'Elsa'")
    const { rows } = await run('public.copy_roster_day($1, $2, $3)', [SUNDAY, NEXT, data.blocks[0]!.id])
    expect(rows).toEqual([{ r: 1 }])
    const after = await month()
    expect([one, two, three, four, other].map((row) => cell(after, row, NEXT))).toEqual([[a, b, 'anak'], [a], [], [], []])
    expect((await run('public.copy_roster_day($1, $2)', [SUNDAY, NEXT])).rows).toEqual([{ r: 1 }])
    expect(cell(await month(), other, NEXT)).toEqual([a])
  })

  it('JD-6 hari khusus menggantikan format mingguan dan membawa nama yang sudah diisi', async () => {
    const id = await addHelper('Bagas')
    const day = '2026-12-13'
    const regular = rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id
    await fill(regular, day, [id])
    await fill(regular, SUNDAY, [id])
    await run("public.add_special_day($1, ' Natal ')", [day])
    await refused(run("public.add_special_day($1, 'Natal')", [day]), 'hari_khusus_sudah_ada')
    const data = await month()
    expect(data.days.map((d) => [d.day, d.special, d.title])).toEqual([
      ['2026-12-06', false, null], ['2026-12-13', true, 'Natal'], ['2026-12-20', false, null], ['2026-12-27', false, null],
    ])
    const special = rowOf(data, 'Ibadah Reguler I', 'WL 1', day).id
    expect([cell(data, special, day), cell(data, regular, day), cell(data, regular, SUNDAY)]).toEqual([[id], [], [id]])
    await refused(fill(regular, day, [id]), 'tanggal_jadwal_tidak_cocok')
    await refused(fill(special, SUNDAY, [id]), 'tanggal_jadwal_tidak_cocok')
    await refused(run('public.copy_roster_day($1, $2)', [SUNDAY, day]), 'tanggal_jadwal_tidak_cocok')

    // Mengubah hari khusus tidak menyentuh format mingguan.
    const block = data.blocks.find((b) => b.special_date === day)!
    await run("public.save_roster_block($1, 'Ibadah Natal 1', '10:00', null)", [block.id])
    await run('public.remove_roster_row($1)', [special])
    const changed = await month()
    expect(changed.blocks.find((b) => b.id === block.id)).toMatchObject({ name: 'Ibadah Natal 1', time: '10:00' })
    expect(rowOf(changed, 'Ibadah Reguler I', 'WL 1').removed).toBe(false)

    await run('public.remove_special_day($1)', [day])
    const back = await month()
    expect(back.days[1]).toMatchObject({ special: false, title: null })
    expect(back.blocks).toHaveLength(8)
  })
  it('JD-6 hari khusus boleh di luar hari Minggu, misalnya 1 Januari', async () => {
    await run("public.add_special_day('2027-01-01', 'Tahun Baru')")
    expect((await month('2027-01')).days.map((d) => d.day)).toEqual(['2027-01-01', '2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'])
  })

  it('JD-7 dress code dan izin tersimpan per tanggal', async () => {
    const id = await addHelper('Bagas')
    await run('public.save_roster_day($1, null, $2, $3)', [SUNDAY, ' Colorful ', [id, id]])
    expect((await month()).days[0]).toMatchObject({ dress_code: 'Colorful', leaves: [id] })
    await run('public.save_roster_day($1, null, $2, $3)', [SUNDAY, '', []])
    expect((await month()).days[0]).toMatchObject({ dress_code: null, leaves: [] })
  })
  it('profil pembina berisi jadwal dan izin mulai hari ini', async () => {
    const id = await addHelper('Bagas')
    const data = await month()
    const row = rowOf(data, 'Ibadah Reguler II', 'WL 1').id
    for (const day of [SUNDAY, NEXT]) await fill(row, day, [id])
    for (const day of [SUNDAY, '2026-12-27']) await run('public.save_roster_day($1, null, null, $2)', [day, [id]])
    const { r } = await t.one<{ r: object }>('pembina', 'select public.helper_detail($1) as r', [id])
    expect(r).toMatchObject({ upcoming: [{ day: NEXT, service: 'Ibadah Reguler II', time: '09:30', task: 'WL 1' }], leaves: ['2026-12-27'] })
  })

  it('JD-8 tugas yang dihapus hilang dari jadwal mendatang, tetapi bulan yang sudah lewat tetap utuh', async () => {
    const id = await addHelper('Bagas')
    const row = rowOf(await month(), 'Ibadah Reguler I', 'Singer').id
    for (const day of ['2026-11-01', SUNDAY, NEXT]) await fill(row, day, [id])
    await run('public.remove_roster_row($1)', [row])
    const names = async (name: string) => (await month(name)).blocks[0]!.rows.map((r) => r.name)
    expect(await names('2027-01')).not.toContain('Singer')
    const december = await month()
    expect(rowOf(december, 'Ibadah Reguler I', 'Singer').removed).toBe(true)
    expect([cell(december, row, SUNDAY), cell(december, row, NEXT)]).toEqual([[id], []])
    expect(await names('2026-11')).toContain('Singer')
    expect((await run('public.copy_roster_day($1, $2)', [SUNDAY, NEXT])).rows).toEqual([{ r: 0 }])

    const block = (await month()).blocks[0]!.id
    await run('public.remove_roster_block($1)', [block])
    expect((await month('2027-01')).blocks).toHaveLength(7)
    expect((await month('2026-11')).blocks).toHaveLength(8)
  })
  it('format bisa ditambah, diubah, dan diurutkan per bagian', async () => {
    const block = (await month()).blocks.find((b) => b.name === 'Ibadah Reguler VI')!
    const save = async (id: string | null, section: string, name: string) =>
      (await t.one<{ r: string }>('superadmin', 'select public.save_roster_row($1, $2, $3, $4, null, null) as r', [id, block.id, section, name])).r
    const rows = async () => (await month()).blocks.find((b) => b.id === block.id)!.rows.map((r) => `${r.section}: ${r.name}`)
    const singer = await save(null, 'PW', 'Singer')
    await save(null, 'Laporan', 'Dokumentasi')
    expect(await rows()).toEqual(['Persiapan: Doper', 'PW: WL 1', 'PW: WL 2', 'PW: Pemusik', 'PW: Singer', 'Pengajaran: Firman', 'Pengajaran: Asisten', 'Laporan: Hitung Persembahan', 'Laporan: Pencatat Laporan', 'Laporan: Dokumentasi'])
    await run('public.move_roster_row($1, true)', [singer])
    await run('public.move_roster_row($1, true)', [rowOf(await month(), 'Ibadah Reguler VI', 'Firman').id])
    expect(await rows()).toEqual(['Persiapan: Doper', 'PW: WL 1', 'PW: WL 2', 'PW: Singer', 'PW: Pemusik', 'Pengajaran: Firman', 'Pengajaran: Asisten', 'Laporan: Hitung Persembahan', 'Laporan: Pencatat Laporan', 'Laporan: Dokumentasi'])
    await save(singer, 'Persiapan', 'Backing Vocal')
    expect((await rows()).slice(0, 3)).toEqual(['Persiapan: Doper', 'Persiapan: Backing Vocal', 'PW: WL 1'])

    const copy = (await t.one<{ r: string }>('superadmin', "select public.save_roster_block(null, 'Ibadah Reguler VII', '20:00', 'Pasukan 6', null, $1) as r", [block.id])).r
    const added = (await month()).blocks.find((b) => b.id === copy)!
    expect([added.name, added.time, added.team, added.rows.length]).toEqual(['Ibadah Reguler VII', '20:00', 'Pasukan 6', 10])
  })
})

interface Planned { name: string; day: string; time: string; made: boolean }
const services = async (from = '2026-12-01', to = '2027-12-31') =>
  (await t.db.query<Planned>(
    "select name, service_date::text as day, to_char(start_time, 'HH24:MI') as time, roster_block is not null as made from public.services where service_date between $1 and $2 order by service_date, start_time, name", [from, to])).rows
const onDay = async (day: string) => (await services(day, day)).map((s) => `${s.time} ${s.name}`)
const make = async (name = '2026-12') => (await t.one<{ r: number }>('superadmin', 'select public.make_roster($1) as r', [name])).r
const blockOf = async (name: string, special: string | null = null) => (await month()).blocks.find((b) => b.name === name && b.special_date === special)!.id
const setTimes = (day: string, times: Record<string, string | null>) => run('public.save_roster_times($1, $2)', [day, JSON.stringify(times)])
const add = (name: string, day: string, time: string, who: Who = 'pembina') =>
  t.one<{ id: string }>(who, 'insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id', [name, day, time])
const WEEK = ['07:30 Ibadah Reguler I', '09:30 English Service II', '09:30 Ibadah Reguler II', '11:30 English Service III', '11:30 Ibadah Reguler III', '13:30 Ibadah Reguler IV', '16:30 Ibadah Reguler V', '18:30 Ibadah Reguler VI']

describe.runIf(branch === 'arcadia')('Kegiatan di Arcadia', () => {
  it('JD-12 tetap ditambah sendiri', () => refused(run("public.make_roster('2026-12')"), 'jadwal_tidak_tersedia'))
})

// Jam di tes ini Kamis, 10 Desember 2026.
describe.runIf(branch === 'mdl')('Kegiatan dari jadwal pelayanan', () => {
  it('JD-12 membuat jadwal sebulan ikut membuat kegiatannya, mulai hari ini, dan hanya sekali', async () => {
    expect((await month()) as object).toMatchObject({ made: false, times: [] })
    expect(await make()).toBe(24)
    expect((await month()) as object).toMatchObject({ made: true })
    expect([...new Set((await services()).map((s) => s.day))]).toEqual(['2026-12-13', '2026-12-20', '2026-12-27'])
    expect(await onDay('2026-12-20')).toEqual(WEEK)
    expect(await make()).toBe(0)
    expect(await make('2027-01')).toBe(40)
    expect(await make('2026-11')).toBe(0)
    expect((await t.db.query('select count(*)::int as n from public.attendance')).rows).toEqual([{ n: 0 }])
  })
  it('JD-12 mengisi nama kakak tidak membuat kegiatan', async () => {
    await fill(rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id, NEXT, [await addHelper('Bagas')])
    expect(await services()).toEqual([])
  })
  it('JD-12 kegiatan bernama sama yang sudah ada tidak dibuat dua kali dan jamnya tidak diganti', async () => {
    await add('ibadah reguler V', NEXT, '16:00')
    await add('Menara Doa', NEXT, '05:00')
    expect(await make()).toBe(23)
    expect(await onDay(NEXT)).toEqual(['05:00 Menara Doa', ...WEEK.slice(0, 6), '16:00 ibadah reguler V', WEEK[7]])
    await run('public.save_roster_block($1, $2, $3, null)', [await blockOf('Ibadah Reguler V'), 'Ibadah Reguler V', '17:00'])
    expect(await onDay(NEXT)).toContain('16:00 ibadah reguler V')
    expect(await onDay('2026-12-27')).toContain('17:00 Ibadah Reguler V')
  })
  it('JD-12 mengubah, menambah, dan menghapus ibadah di format ikut mengubah kegiatan yang belum mulai', async () => {
    await make()
    const [five, six] = [await blockOf('Ibadah Reguler V'), await blockOf('Ibadah Reguler VI')]
    await run('public.save_roster_block($1, $2, $3, null)', [five, 'Ibadah Sore', '16:00'])
    await run('public.remove_roster_block($1)', [six])
    await run("public.save_roster_block(null, 'Ibadah Malam', '19:00', null)")
    expect((await onDay(NEXT)).slice(-2)).toEqual(['16:00 Ibadah Sore', '19:00 Ibadah Malam'])
    expect(await services()).toHaveLength(24)
  })
  it('JD-12 kegiatan yang sudah punya absen atau laporan tidak diubah lagi oleh jadwal', async () => {
    await make()
    const id = async (name: string) => (await t.db.query<{ id: string }>('select id from public.services where name = $1 and service_date = $2', [name, NEXT])).rows[0]!.id
    const kid = (await t.db.query<{ id: string }>("insert into public.kids (id, name) values ('AAAA-0001', 'Anak') on conflict (id) do update set name = excluded.name returning id")).rows[0]!.id
    await t.db.query("insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, 'Manual', private.clock())", [await id('Ibadah Reguler V'), kid])
    await t.db.query("insert into public.service_reports (service_id, status, version, content, updated_at) values ($1, 'draf', 1, '{}', private.clock())", [await id('Ibadah Reguler VI')])
    const [five, six] = [await blockOf('Ibadah Reguler V'), await blockOf('Ibadah Reguler VI')]
    await refused(setTimes(NEXT, { [five]: '16:00' }), 'ibadah_sudah_berjalan')
    await refused(setTimes(NEXT, { [six]: null }), 'ibadah_sudah_berjalan')
    await setTimes(NEXT, { [five]: '16:30', [six]: '18:30' })
    await refused(setTimes('2026-12-06', { [five]: '16:00' }), 'tanggal_jadwal_tidak_cocok')
    await run('public.save_roster_block($1, $2, $3, null)', [six, 'Ibadah Reguler VI', '19:00'])
    expect((await onDay(NEXT)).slice(-2)).toEqual(WEEK.slice(-2))
    expect(await onDay('2026-12-27')).toContain('19:00 Ibadah Reguler VI')
    await run('public.remove_roster_block($1)', [five])
    expect(await onDay(NEXT)).toContain('16:30 Ibadah Reguler V')
    expect(await onDay('2026-12-27')).not.toContain('16:30 Ibadah Reguler V')
  })

  it('JD-13 jam satu tanggal bisa diubah atau ibadahnya ditiadakan, tanpa menyentuh minggu lain', async () => {
    const helper = await addHelper('Bagas')
    const [five, six] = [await blockOf('Ibadah Reguler V'), await blockOf('Ibadah Reguler VI')]
    for (const [name, day] of [['Ibadah Reguler V', NEXT], ['Ibadah Reguler VI', NEXT], ['Ibadah Reguler VI', SUNDAY]] as const) await fill(rowOf(await month(), name, 'WL 1').id, day, [helper])
    // Boleh diatur sebelum jadwalnya dibuat.
    await setTimes(NEXT, { [five]: '16:00', [six]: null })
    expect(await services()).toEqual([])
    expect(await make()).toBe(23)
    expect(await onDay(NEXT)).toEqual([...WEEK.slice(0, 6), '16:00 Ibadah Reguler V'])
    expect(await onDay('2026-12-27')).toEqual(WEEK)
    expect((await month()) as object).toMatchObject({ times: expect.arrayContaining([{ block_id: five, day: NEXT, time: '16:00' }, { block_id: six, day: NEXT, time: null }]) })
    // Yang ditiadakan juga hilang dari tugas kakaknya, dan tidak ikut disalin.
    const { r } = await t.one<{ r: { upcoming: object[] } }>('pembina', 'select public.helper_detail($1) as r', [helper])
    expect(r.upcoming).toMatchObject([{ day: NEXT, service: 'Ibadah Reguler V', time: '16:00' }])
    expect((await run('public.copy_roster_day($1, $2, $3)', [SUNDAY, NEXT, six])).rows).toEqual([{ r: 0 }])

    await setTimes(NEXT, { [five]: '16:30', [six]: '18:30' })
    expect(await onDay(NEXT)).toEqual(WEEK)
    expect((await month()) as object).toMatchObject({ times: [] })
    await setTimes('2026-12-21', { [five]: '10:00' })
    expect((await month()) as object).toMatchObject({ times: [] })
  })
  it('NT-1 dan NT-3 mengikuti jam yang diubah', async () => {
    const helper = await addHelper('Bagas')
    await fill(rowOf(await month(), 'Ibadah Reguler V', 'WL 1').id, NEXT, [helper])
    const print = async () => (await t.db.query<{ print: string }>("select print from private.roster_prints('2026-12-01')")).rows.map((item) => item.print)
    const before = await print()
    await setTimes(NEXT, { [await blockOf('Ibadah Reguler V')]: '16:00' })
    expect(await print()).not.toEqual(before)
    await setTimes(NEXT, { [await blockOf('Ibadah Reguler V')]: null })
    expect(await print()).toEqual([])
  })

  it('JD-6 hari khusus memakai kegiatannya sendiri, lalu kembali seperti biasa waktu dihapus', async () => {
    const [five, six] = [await blockOf('Ibadah Reguler V'), await blockOf('Ibadah Reguler VI')]
    await setTimes(NEXT, { [five]: '16:00', [six]: null })
    await make()
    const before = (await t.db.query('select id from public.services where service_date = $1 order by start_time, name', [NEXT])).rows
    await run("public.add_special_day($1, 'Paskah')", [NEXT])
    expect(await onDay(NEXT)).toEqual([...WEEK.slice(0, 6), '16:00 Ibadah Reguler V'])
    // Kegiatannya tetap yang sama, jadi tautannya tidak putus.
    expect((await t.db.query('select id from public.services where service_date = $1 order by start_time, name', [NEXT])).rows).toEqual(before)
    for (const block of (await month()).blocks.filter((b) => b.special_date === NEXT).slice(2)) await run('public.remove_roster_block($1)', [block.id])
    await run("public.save_roster_block($1, 'Ibadah Paskah', '08:00', null)", [await blockOf('Ibadah Reguler I', NEXT)])
    expect(await onDay(NEXT)).toEqual(['08:00 Ibadah Paskah', '09:30 Ibadah Reguler II'])
    await setTimes(NEXT, { [await blockOf('Ibadah Paskah', NEXT)]: '08:30' })
    expect((await onDay(NEXT))[0]).toBe('08:30 Ibadah Paskah')
    await run('public.remove_special_day($1)', [NEXT])
    expect(await onDay(NEXT)).toEqual(WEEK)

    await run("public.add_special_day('2026-12-25', 'Natal')")
    expect(await onDay('2026-12-25')).toEqual(WEEK)
    // Bulan yang jadwalnya belum dibuat tetap tanpa kegiatan.
    await run("public.add_special_day('2027-01-01', 'Tahun Baru')")
    expect(await onDay('2027-01-01')).toEqual([])
  })

  it('JD-14 jam yang diubah di Kegiatan ikut berubah di jadwal, dan yang dihapus tidak dibuat lagi', async () => {
    await make()
    const [one, two] = [await blockOf('Ibadah Reguler I'), await blockOf('Ibadah Reguler II')]
    await t.as('pembina', "update public.services set start_time = '08:00' where name = 'Ibadah Reguler I' and service_date = $1", [NEXT])
    await t.as('superadmin', "delete from public.services where name = 'Ibadah Reguler II' and service_date = $1", [NEXT])
    // Dikembalikan ke jam biasanya: mengikuti format lagi.
    for (const time of ['17:00', '16:30']) await t.as('pembina', "update public.services set start_time = $2 where name = 'Ibadah Reguler V' and service_date = $1", [NEXT, time])
    expect(((await month()) as unknown as { times: object[] }).times).toHaveLength(2)
    expect((await month()) as object).toMatchObject({ times: expect.arrayContaining([{ block_id: one, day: NEXT, time: '08:00' }, { block_id: two, day: NEXT, time: null }]) })
    expect(await make()).toBe(0)
    expect((await onDay(NEXT)).slice(0, 2)).toEqual(['08:00 Ibadah Reguler I', '09:30 English Service II'])
    // Dipindah harinya: menjadi kegiatan biasa, dan tanggal lamanya tidak dibuat lagi.
    await t.as('pembina', "update public.services set service_date = '2026-12-21' where name = 'Ibadah Reguler III' and service_date = $1", [NEXT])
    expect(await make()).toBe(0)
    expect(await services('2026-12-21', '2026-12-21')).toEqual([{ name: 'Ibadah Reguler III', day: '2026-12-21', time: '11:30', made: false }])
    // Nama yang diganti tidak dikembalikan.
    await t.as('pembina', "update public.services set name = 'Ibadah Reguler IV Gabungan' where name = 'Ibadah Reguler IV' and service_date = $1", [NEXT])
    await make()
    expect(await onDay(NEXT)).toContain('13:30 Ibadah Reguler IV Gabungan')
    expect(await onDay(NEXT)).not.toContain('13:30 Ibadah Reguler IV')
  })
})
