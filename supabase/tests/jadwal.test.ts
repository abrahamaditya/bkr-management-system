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
  await t.db.exec('truncate public.roster_blocks, public.roster_days cascade; delete from public.helpers; truncate public.audit_log')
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
  days: { day: string; special: boolean; title: string | null; dress_code: string | null; note: string | null; leaves: string[] }[]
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
      ["public.save_roster_day($1, null, 'Merah', null, '{}')", [SUNDAY]],
      ["public.add_special_day($1, 'Natal')", ['2026-12-13']],
      ['public.remove_special_day($1)', ['2026-12-13']],
      ["public.save_roster_block($1, 'X', '10:00', null)", [block]],
      ["public.save_roster_row($1, $2, 'PW', 'X', null, null)", [row, block]],
      ['public.move_roster_row($1, true)', [row]],
      ['public.remove_roster_row($1)', [row]],
      ['public.remove_roster_block($1)', [block]],
    ] as [string, unknown[]][])
      await refused(run(sql, params, 'pembina'), 'khusus_superadmin')
    await refused(t.as('superadmin', 'delete from public.roster_entries'), 'permission denied')
    expect((await month('2026-12', 'stranger')).blocks).toEqual([])
  })
  it('data yang disimpan di HP tidak berisi nomor HP dan tanggal lahir pembina', async () => {
    await addHelper('Bagas', { mobile: '081200011', birth_date: '1999-01-01' })
    expect(Object.keys((await month()).people[0]!).sort()).toEqual(['active', 'duties', 'id', 'name', 'teams'])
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
    await run('public.save_roster_day($1, null, null, null, $2)', [NEXT, [c]])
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

  it('JD-7 dress code, catatan, dan izin tersimpan per tanggal', async () => {
    const id = await addHelper('Bagas')
    await run('public.save_roster_day($1, null, $2, $3, $4)', [SUNDAY, ' Colorful ', 'Pakai sepatu tertutup', [id, id]])
    expect((await month()).days[0]).toMatchObject({ dress_code: 'Colorful', note: 'Pakai sepatu tertutup', leaves: [id] })
    await run('public.save_roster_day($1, null, $2, null, $3)', [SUNDAY, '', []])
    expect((await month()).days[0]).toMatchObject({ dress_code: null, note: null, leaves: [] })
  })
  it('profil pembina berisi jadwal dan izin mulai hari ini', async () => {
    const id = await addHelper('Bagas')
    const data = await month()
    const row = rowOf(data, 'Ibadah Reguler II', 'WL 1').id
    for (const day of [SUNDAY, NEXT]) await fill(row, day, [id])
    for (const day of [SUNDAY, '2026-12-27']) await run('public.save_roster_day($1, null, null, null, $2)', [day, [id]])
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
  it('kegiatan dan absen tidak tersentuh jadwal', async () => {
    await fill(rowOf(await month(), 'Ibadah Reguler I', 'WL 1').id, SUNDAY, [await addHelper('Bagas')])
    expect((await t.db.query('select count(*)::int as n from public.services')).rows).toEqual([{ n: 0 }])
  })
})
