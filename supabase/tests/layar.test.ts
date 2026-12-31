// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const branch = __BRANCH__
const arcadia = branch === 'arcadia'
let t: TestDatabase
beforeAll(async () => {
  t = await openDatabase(branch)
}, 60_000)

const call = async <T>(sql: string, params: unknown[] = [], who: Who = 'pembina') => (await t.one<{ r: T }>(who, `select ${sql} as r`, params)).r
interface ListedKid {
  id: string
  attended: number
  points: number
  completeness: string
}
const listed = async (kid: string, scope: string) => (await call<ListedKid[]>('public.kid_list($1)', [scope])).find((k) => k.id === kid)!
const scopeNow = async () => (await call<{ scopes: string[] }>('public.app_context()')).scopes[0]!

describe('Akses data layar', () => {
  it('akun tanpa peran mendapat daftar kosong, tanpa login ditolak', async () => {
    const kid = await t.addKid('Anak Rahasia')
    const service = await t.addService('Kegiatan Rahasia')
    await t.record(service, kid)
    const scope = await scopeNow()
    expect(await call('public.kid_list($1)', [scope], 'stranger')).toEqual([])
    expect(await call('public.service_list($1)', [scope], 'stranger')).toEqual([])
    expect(await call('public.kid_detail($1, $2)', [kid, scope], 'stranger')).toBeNull()
    expect(await call('public.service_attendance($1)', [service], 'stranger')).toBeNull()
    expect(await call('public.today_overview()', [], 'stranger')).toEqual({ services: [], unique_kids: 0 })
    expect(await call('public.app_context()', [], 'stranger')).toMatchObject({ scopes: null })
    for (const fn of ['app_context()', 'today_overview()', `kid_list('${scope}')`, `kid_detail('${kid}', '${scope}')`])
      await expect(t.as('anon', `select public.${fn}`), fn).rejects.toThrow(/permission denied/)
  })
  it('daftar yang isinya sama tidak dikirim lagi, dan yang berubah dikirim utuh', async () => {
    const scope = await scopeNow()
    type Answer = { version: string; data?: unknown }
    const ask = (list: string, key: string, seen: string | null = null, who: Who = 'pembina') => call<Answer>('public.changed_list($1, $2, $3)', [list, key, seen], who)
    const kid = await t.addKid('Anak Lama')
    const service = await t.addService('Kegiatan Sama')
    await t.record(service, kid)
    for (const [list, key, fn] of [['kids', scope, 'kid_list'], ['services', scope, 'service_list'], ['attendance', service, 'service_attendance'], ['elsewhere', service, 'attended_elsewhere']] as const) {
      const first = await ask(list, key)
      expect(first.data, list).toEqual(await call(`public.${fn}($1)`, [key]))
      expect(await ask(list, key, first.version), list).toEqual({ version: first.version })
    }
    const before = await ask('kids', scope)
    await t.as('pembina', "update public.kids set name = 'Anak Baru Diubah' where id = $1", [kid])
    const after = await ask('kids', scope, before.version)
    expect(after.version).not.toBe(before.version)
    expect(JSON.stringify(after.data)).toContain('Anak Baru Diubah')
    expect((await ask('kids', scope, null, 'stranger')).data).toEqual([])
    await expect(ask('kids', scope, null, 'anon')).rejects.toThrow(/permission denied/)
  })
  it('pembina tidak bisa menggabungkan data', async () => {
    const [a, b] = [await t.addKid('Satu'), await t.addKid('Dua')]
    await expect(call('public.merge_preview($1, $2)', [a, b])).rejects.toThrow('khusus_superadmin')
    await expect(call('public.merge_kids($1, $2, 0, 0)', [a, b])).rejects.toThrow('khusus_superadmin')
  })
})

describe('Rentang data', () => {
  it('PR-7 tahun ini selalu ada di MDL, Arcadia memakai periode', async () => {
    const context = await call<{ scopes: string[]; active_period: string | null }>('public.app_context()')
    const year = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(new Date())
    if (arcadia) expect(context).toMatchObject({ scopes: ['2025-26'], active_period: '2025-26' })
    else expect(context).toMatchObject({ scopes: expect.arrayContaining([year]), active_period: null })
  })
  it('AN-16 daftar anak membawa bahan filter, tanpa isi nomor HP dan alamatnya', async () => {
    const kid = await t.addKid('Anak Filter')
    await t.db.query("update public.kids set mobile = '08123456789', address = '-', birth_date = '2018-05-01', created_at = '2026-01-05 12:00+07' where id = $1", [kid])
    const { rows } = await t.db.query<{ id: string }>("insert into public.services (name, service_date, start_time) values ('Lama', '2026-02-01', '09:00') returning id")
    await t.db.query("insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, 'Manual', '2026-02-01 09:00+07')", [rows[0]!.id, kid])
    const found = await listed(kid, await scopeNow())
    expect(found).toMatchObject({ registered: '2026-01-05', last: '2026-02-01', missing: expect.arrayContaining(['address', 'parent_name', 'school']) })
    expect(JSON.stringify(found)).not.toContain('08123456789')
    expect(found).toHaveProperty('possible')
  })
  it('AN-18 anak terdaftar sebagai anak tetap, dan statusnya bisa diubah pembina', async () => {
    const kid = await t.addKid('Anak Status')
    expect(await listed(kid, await scopeNow())).toMatchObject({ one_time: false })
    await t.one('pembina', 'update public.kids set one_time = true where id = $1 returning id', [kid])
    expect(await listed(kid, await scopeNow())).toMatchObject({ one_time: true })
    expect(await call<{ kid: object }>('public.kid_detail($1, $2)', [kid, await scopeNow()])).toMatchObject({ kid: { one_time: true } })
  })
  it('AN-13 dan X-6 anak tetap tampil, hanya kehadirannya mengikuti rentang', async () => {
    const kid = await t.addKid('Anak Rentang')
    await t.record(await t.addService('Kegiatan Rentang 1'), kid)
    await t.record(await t.addService('Kegiatan Rentang 2'), kid)
    expect(await listed(kid, await scopeNow())).toMatchObject({ attended: 2, points: arcadia ? 20 : 0 })
    expect(await listed(kid, '1999')).toMatchObject({ attended: 0, points: 0 })
  })
})

describe('AN-14 kelengkapan data', () => {
  it.each([
    ['lengkap', {}],
    ['cukup', { school: '-' }],
    ['cukup', { school: null }],
    ['kurang', { mobile: null }],
    ['kurang', { address: ' - ' }],
    ['kurang', { birth_date: null }],
    ['kurang', { mother_name: null, school: null }],
    ['kurang', { mother_name: '-', father_name: ' - ' }],
    ['lengkap', { mother_name: null, father_name: 'Bapak' }],
    ['lengkap', { mother_name: null, guardian_name: 'Oma' }],
  ])('%s kalau %o', async (expected, change) => {
    const data = { name: 'Lengkap', birth_date: '2018-01-01', address: 'Jl. A', mobile: '0812', mother_name: 'Ibu', school: 'SD', ...change }
    const keys = Object.keys(data)
    const { id } = await t.one<{ id: string }>(
      'pembina',
      `insert into public.kids (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
      Object.values(data),
    )
    expect((await listed(id, await scopeNow())).completeness).toBe(expected)
  })
})

describe('AN-1 Papi, Mami, dan Lainnya', () => {
  it('disimpan terpisah, digabung otomatis, dan gabungannya tidak bisa diisi langsung', async () => {
    const kid = await t.addKid('Anak Orang Tua')
    const names = () => t.one('pembina', 'select father_name, mother_name, guardian_name, parent_name from public.kids where id = $1', [kid])
    expect(await names()).toEqual({ father_name: null, mother_name: null, guardian_name: null, parent_name: null })
    await t.as('pembina', "update public.kids set father_name = ' Bapak ', mother_name = 'Ibu', guardian_name = '  ' where id = $1", [kid])
    expect(await names()).toEqual({ father_name: 'Bapak', mother_name: 'Ibu', guardian_name: null, parent_name: 'Bapak / Ibu' })
    await t.as('pembina', "update public.kids set father_name = null, guardian_name = 'Oma' where id = $1", [kid])
    expect(await names()).toMatchObject({ parent_name: 'Ibu / Oma' })
    await expect(t.as('pembina', "update public.kids set parent_name = 'Lain' where id = $1", [kid])).rejects.toThrow()
    const { rows } = await t.db.query<{ kolom: string[] }>("select detail -> 'kolom' as kolom from public.audit_log where action = 'anak_diubah' and subject = $1 order by id", [kid])
    expect(rows.map((row) => row.kolom)).toEqual([['father_name', 'mother_name'], ['father_name', 'guardian_name']])
  })
})

describe('Profil anak', () => {
  it('KG-7 riwayat memakai nama kegiatan terbaru', async () => {
    const kid = await t.addKid('Anak Riwayat')
    const id = await t.addService('Nama Lama')
    await t.record(id, kid)
    await t.as('pembina', `update public.services set name = 'Nama Baru' where id = $1`, [id])
    const detail = await call<{ attended: number; days: { attended: { name: string; service_id: string; method: string; attended_at: string }[] }[] }>('public.kid_detail($1, $2)', [kid, await scopeNow()])
    expect(detail.attended).toBe(1)
    const item = detail.days.flatMap((day) => day.attended).find((a) => a.service_id === id)!
    expect(item).toMatchObject({ name: 'Nama Baru', method: 'Manual' })
    expect(Date.now() - Date.parse(item.attended_at)).toBeLessThan(86_400_000)
  })
  it('tanggal ibadah sebelum anak didaftarkan tidak dihitung tidak hadir', async () => {
    const past = await t.one<{ scope: string }>('pembina', `insert into public.services (name, service_date, start_time) values ('Lama', private.today() - 10, '09:00') returning scope`)
    const kid = await t.addKid('Anak Baru')
    const detail = await call<{ days: { date: string }[] }>('public.kid_detail($1, $2)', [kid, past.scope])
    const { today } = await t.one<{ today: string }>('pembina', 'select private.today()::text as today')
    expect(detail.days.every((day) => day.date >= today)).toBe(true)
  })
  it('AN-9 pratinjau hapus menghitung semua absen dan poin', async () => {
    const kid = await t.addKid('Anak Pratinjau')
    await t.record(await t.addService('Pratinjau 1'), kid)
    await t.record(await t.addService('Pratinjau 2'), kid)
    expect(await call('public.kid_delete_preview($1)', [kid])).toEqual({ attendance: 2, points: arcadia ? 20 : 0 })
  })
})

describe('AB-12 hadir di kegiatan lain', () => {
  it('hanya kegiatan lain di tanggal yang sama', async () => {
    const kid = await t.addKid('Anak Dua Kegiatan')
    const [here, other] = [await t.addService('Lain Kegiatan A'), await t.addService('Lain Kegiatan B')]
    await t.record(here, kid)
    await t.record(other, kid)
    const names = async (service: string, who: Who = 'pembina') =>
      (await call<{ kid_id: string; name: string; time: string }[]>('public.attended_elsewhere($1)', [service], who)).filter((row) => row.kid_id === kid)
    expect(await names(here)).toEqual([{ kid_id: kid, name: 'Lain Kegiatan B', time: expect.stringMatching(/^\d\d:\d\d$/) }])
    const past = await t.one<{ id: string }>('pembina', `insert into public.services (name, service_date, start_time) values ('Minggu Lalu', private.today() - 7, '09:00') returning id`)
    expect(await names(past.id)).toEqual([])
    expect(await names(here, 'stranger')).toEqual([])
  })
})

describe('Hari Ini', () => {
  it('HI-1 hanya kegiatan hari ini, anak yang hadir dua kali dihitung sekali', async () => {
    const db = await openDatabase(branch)
    await db.db.exec(`create or replace function private.clock() returns timestamptz language sql stable as $$ select timestamptz '2026-12-27 09:20+07' $$`)
    const add = async (name: string, date: string, time: string) =>
      (await db.one<{ id: string }>('pembina', 'insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id', [name, date, time])).id
    const late = await add('Siang', '2026-12-27', '10:00')
    const early = await add('Pagi', '2026-12-27', '09:30')
    await add('Kemarin', '2026-12-26', '09:30')
    const [a, b] = [await db.addKid('A'), await db.addKid('B')]
    await db.db.exec(`insert into public.attendance (service_id, kid_id, method) values ('${early}', '${a}', 'Manual'), ('${late}', '${a}', 'Manual'), ('${early}', '${b}', 'Manual')`)
    const overview = (await db.one<{ r: { services: { name: string; present: number }[]; unique_kids: number } }>('pembina', 'select public.today_overview() as r')).r
    expect(overview.services.map((s) => [s.name, s.present])).toEqual([['Pagi', 2], ['Siang', 1]])
    expect(overview.unique_kids).toBe(2)
  })
})

describe('Gabung data dobel', () => {
  const pair = async () => {
    const keep = await t.addKid('Kezia Gunardi')
    const remove = await t.addKid('Kezia Gunadi')
    await t.as('pembina', `update public.kids set school = 'SD Tetap' where id = $1`, [keep])
    await t.as('pembina', `update public.kids set school = 'SD Lain', mobile = '0812', birth_date = '2018-10-05' where id = $1`, [remove])
    const both = await t.addService(`Dihadiri keduanya ${keep}`)
    const only = await t.addService(`Dihadiri satu ${keep}`)
    await t.record(both, keep)
    await t.record(both, remove)
    await t.record(only, remove)
    return { keep, remove, both, only }
  }
  // Di Arcadia setiap absen memberi poin, jadi poinnya dinolkan dulu untuk menguji pemindahan absen.
  const clearPoints = (kid: string) => t.db.query('delete from public.kid_points where kid_id = $1', [kid])

  it('absen dipindah, yang dobel dibuang, data kosong diisi, nama tetap', async () => {
    const { keep, remove, both, only } = await pair()
    await clearPoints(remove)
    const plan = await call('public.merge_preview($1, $2)', [keep, remove], 'superadmin')
    expect(plan).toEqual({ moved: 1, duplicate: 1, before: 1, filled: ['birth_date', 'mobile'], has_points: false })
    await call('public.merge_kids($1, $2, 1, 1)', [keep, remove], 'superadmin')
    expect(await t.one('pembina', 'select name, school, mobile, birth_date::text from public.kids where id = $1', [keep])).toEqual({
      name: 'Kezia Gunardi',
      school: 'SD Tetap',
      mobile: '0812',
      birth_date: '2018-10-05',
    })
    expect((await t.as('pembina', 'select id from public.kids where id = $1', [remove])).rows).toEqual([])
    const services = (await t.as<{ service_id: string }>('pembina', 'select service_id from public.attendance where kid_id = $1', [keep])).rows.map((r) => r.service_id)
    expect(services.sort()).toEqual([both, only].sort())
    // Di kegiatan yang dihadiri keduanya, absen dobelnya tidak tersisa (AN-9).
    expect((await t.db.query('select kid_id from public.attendance where service_id = $1', [both])).rows).toEqual([{ kid_id: keep }])
    expect((await t.db.query('select id from public.former_kids where id = $1', [remove])).rows).toEqual([])
  })
  it('papi, mami, dan lainnya diisi satu per satu, dan nama yang sama tidak ditulis dua kali', async () => {
    const { keep, remove } = await pair()
    await clearPoints(remove)
    await t.db.query("update public.kids set guardian_name = 'Ibu Contoh' where id = $1", [keep])
    await t.db.query("update public.kids set father_name = 'Bapak Contoh', mother_name = 'ibu contoh', guardian_name = 'Oma Contoh' where id = $1", [remove])
    const plan = await call<{ filled: string[] }>('public.merge_preview($1, $2)', [keep, remove], 'superadmin')
    expect(plan.filled).toEqual(['birth_date', 'father_name', 'mobile'])
    await call('public.merge_kids($1, $2, 1, 1)', [keep, remove], 'superadmin')
    expect(await t.one('pembina', 'select father_name, mother_name, guardian_name from public.kids where id = $1', [keep])).toEqual({ father_name: 'Bapak Contoh', mother_name: null, guardian_name: 'Ibu Contoh' })
  })
  it('ditolak kalau ada absen baru sejak pratinjau, tanpa mengubah apa pun', async () => {
    const { keep, remove } = await pair()
    await clearPoints(remove)
    await expect(call('public.merge_kids($1, $2, 0, 1)', [keep, remove], 'superadmin')).rejects.toThrow('data_berubah')
    expect((await t.as('pembina', 'select id from public.kids where id = any($1)', [[keep, remove]])).rows).toHaveLength(2)
  })
  it.runIf(arcadia)('ditolak kalau data yang dihapus punya poin', async () => {
    const { keep, remove } = await pair()
    await expect(call('public.merge_kids($1, $2, 1, 1)', [keep, remove], 'superadmin')).rejects.toThrow('gabung_punya_poin')
  })
  it('anak yang sama atau tidak ada ditolak', async () => {
    const kid = await t.addKid('Sendiri')
    await expect(call('public.merge_preview($1, $1)', [kid], 'superadmin')).rejects.toThrow('anak_yang_sama')
    await expect(call(`public.merge_preview($1, 'ZZZZ-0000')`, [kid], 'superadmin')).rejects.toThrow('anak_tidak_ditemukan')
  })
})
