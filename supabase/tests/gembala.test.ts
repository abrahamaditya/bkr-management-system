// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import accounts from '../local/accounts.json' with { type: 'json' }
import { runAs } from '../local/database'
import { openDatabase } from './harness'

const mdl = __BRANCH__ === 'mdl'
const { pembina, superadmin, baru } = accounts

interface Numbers {
  id: string
  name: string
  active: boolean
  kids: number
  aged: number
  average_age: number | null
  average_time: string | null
  present: number
  possible: number
  services: { name: string; time: string; attendance: number }[]
}
interface Kid { id: string; name: string; present: number; possible: number; last: string | null; usual: { name: string; time: string } | null }
interface Overview { through: string | null; helpers: Numbers[]; unassigned: { id: string; name: string }[] }

let base: PGlite
beforeAll(async () => {
  base = (await openDatabase(__BRANCH__)).db
  // Minggu malam, setelah semua absen ditutup.
  await clock(base, '2026-12-20 21:00+07')
})
let t: PGlite
beforeEach(async () => {
  await t?.close()
  t = (await base.clone()) as PGlite
})

const clock = (db: PGlite, time: string) =>
  db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '${time}' $$`)
const call = <T = null>(userId: string | null, sql: string, params: unknown[] = []) =>
  runAs(t, userId, async (tx) => (await tx.query<{ r: T }>(`select ${sql} as r`, params)).rows[0]!.r)
const insert = async (sql: string, params: unknown[]) => (await t.query<{ id: string }>(`${sql} returning id`, params)).rows[0]!.id
const helper = (name: string, active = true) => insert('insert into public.helpers (name, active) values ($1, $2)', [name, active])
const kid = (name: string, birth: string | null = null, created = '2026-12-01') =>
  insert('insert into public.kids (name, birth_date, created_at) values ($1, $2, $3)', [name, birth, `${created} 12:00+07`])
async function service(name: string, date: string, time: string, present: string[]) {
  const id = await insert('insert into public.services (name, service_date, start_time) values ($1, $2, $3)', [name, date, time])
  for (const kidId of present)
    await t.query(`insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, 'Manual', $3)`, [id, kidId, `${date} ${time}+07`])
}
const change = (helperId: string, add: string[], remove: string[] = [], by: string = superadmin.id) =>
  call(by, 'public.change_flock($1, $2, $3)', [helperId, add, remove])
const link = (account: string, helperId: string) => t.query('update public.profiles set helper_id = $2 where user_id = $1', [account, helperId])
const mine = (userId: string) => call<{ linked: boolean; through: string | null; kids: Kid[] }>(userId, 'public.my_flock()')
const overview = () => call<Overview>(superadmin.id, 'public.flock_overview()')
const pairs = async () =>
  Object.fromEntries(
    (await call<{ kid_id: string; helper_name: string }[]>(superadmin.id, 'public.shepherd_list()')).map((row) => [row.kid_id, row.helper_name]),
  )
interface Change { kid_id: string | null; name: string; from: string | null; to: string | null; cause: string }
const history = (kidId: string | null = null) => call<Change[]>(superadmin.id, 'public.shepherd_history($1)', [kidId])
const logs = async () =>
  (await t.query<{ action: string; subject: string; detail: object }>("select action, subject, detail from public.audit_log where action like 'gembala%' order by id")).rows

describe.skipIf(mdl)('Arcadia', () => {
  it('GB-2 tidak punya penggembalaan', async () => {
    const [ana, a] = [await helper('Ana'), await kid('Andi')]
    await link(pembina.id, ana)
    await expect(mine(pembina.id)).rejects.toThrow('penggembalaan_tidak_tersedia')
    await expect(overview()).rejects.toThrow('penggembalaan_tidak_tersedia')
    await expect(pairs()).rejects.toThrow('penggembalaan_tidak_tersedia')
    await expect(call(superadmin.id, 'public.helper_flock($1)', [ana])).rejects.toThrow('penggembalaan_tidak_tersedia')
    await expect(change(ana, [a])).rejects.toThrow('penggembalaan_tidak_tersedia')
    await expect(history()).rejects.toThrow('penggembalaan_tidak_tersedia')
    expect((await t.query('select * from public.shepherds')).rows).toEqual([])
  })
})

describe.runIf(mdl)('Pembagian anak', () => {
  it('GB-1 satu anak satu gembala, dan yang sudah punya gembala langsung pindah', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [a, b, c] = [await kid('Andi'), await kid('Budi'), await kid('Citra')]
    await change(ana, [a, b, c])
    await change(beni, [c, c])
    expect(await pairs()).toEqual({ [a]: 'Ana', [b]: 'Ana', [c]: 'Beni' })
    expect((await logs()).slice(3)).toEqual([
      { action: 'gembala_diubah', subject: c, detail: { nama: 'Citra', sebab: 'manual', dari: 'Ana', dari_id: ana, menjadi: 'Beni', menjadi_id: beni } },
    ])
  })
  it('GB-1 melepas anak hanya berlaku untuk anak kakak itu sendiri', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [a, b] = [await kid('Andi'), await kid('Budi')]
    await change(ana, [a])
    await change(beni, [b])
    await change(ana, [], [a, b])
    expect(await pairs()).toEqual({ [b]: 'Beni' })
    expect((await logs()).at(-1)).toEqual({
      action: 'gembala_dilepas', subject: a, detail: { nama: 'Andi', sebab: 'manual', dari: 'Ana', dari_id: ana, menjadi: null, menjadi_id: null },
    })
    // Menyimpan ulang pembagian yang sama tidak menambah catatan.
    const before = (await logs()).length
    await change(beni, [b])
    expect(await logs()).toHaveLength(before)
  })
  it('GB-2 hanya superadmin yang membagi dan melihat pembagian semua kakak', async () => {
    const ana = await helper('Ana')
    const a = await kid('Andi')
    for (const id of [pembina.id, baru.id]) {
      await expect(change(ana, [a], [], id)).rejects.toThrow('khusus_superadmin')
      await expect(call(id, 'public.flock_overview()')).rejects.toThrow('khusus_superadmin')
      await expect(call(id, 'public.helper_flock($1)', [ana])).rejects.toThrow('khusus_superadmin')
      await expect(call(id, 'public.shepherd_list()')).rejects.toThrow('khusus_superadmin')
      await expect(call(id, 'public.shepherd_history()')).rejects.toThrow('khusus_superadmin')
    }
    await expect(call(null, 'public.my_flock()')).rejects.toThrow('permission denied')
    // Tabelnya sendiri tertutup, juga untuk superadmin.
    await expect(runAs(t, superadmin.id, (tx) => tx.query('select * from public.shepherds'))).rejects.toThrow('permission denied')
    expect(await pairs()).toEqual({})
  })
  it('GB-6 kakak yang tidak aktif tetap bisa diberi anak dan tampil di ringkasan', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni', false)]
    const [a, b] = [await kid('Andi'), await kid('Budi')]
    await change(ana, [a])
    await change(beni, [a, b])
    expect(await pairs()).toEqual({ [a]: 'Beni', [b]: 'Beni' })
    await change(beni, [], [a, b])
    expect((await overview()).helpers.map((item) => [item.name, item.active, item.kids])).toEqual([['Ana', true, 0], ['Beni', false, 0]])
  })
  it('GB-6 pembina yang masih menggembalakan tidak bisa dihapus', async () => {
    const ana = await helper('Ana')
    const a = await kid('Andi')
    await change(ana, [a])
    const remove = () => runAs(t, superadmin.id, (tx) => tx.query('delete from public.helpers where id = $1', [ana]))
    await expect(remove()).rejects.toThrow('shepherds_helper')
    await change(ana, [], [a])
    await remove()
    expect((await overview()).helpers).toEqual([])
  })
  it('satu ID anak yang salah membatalkan semuanya', async () => {
    const ana = await helper('Ana')
    const a = await kid('Andi')
    await expect(change(ana, [a, 'ZZZZ-0000'])).rejects.toThrow('anak_tidak_ditemukan')
    await expect(change('00000000-0000-4000-8000-000000000000', [a])).rejects.toThrow('sudah_tidak_ada')
    expect(await pairs()).toEqual({})
  })
  it('AN-9 dan GB-7 menghapus dan menggabungkan data anak', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [keep, double, other, gone] = [await kid('Kezia Gunardi'), await kid('Kezia Gunadi'), await kid('Kezia G'), await kid('Pindah')]
    await change(ana, [double, gone])
    await change(beni, [other])
    const merge = (remove: string) => call(superadmin.id, 'public.merge_kids($1, $2, 0, 0)', [keep, remove])
    const plan = (remove: string) => call<{ filled: string[] }>(superadmin.id, 'public.merge_preview($1, $2)', [keep, remove])
    expect((await plan(double)).filled).toEqual(['shepherd'])
    await merge(double)
    expect((await plan(other)).filled).toEqual([])
    await merge(other)
    await runAs(t, superadmin.id, (tx) => tx.query('delete from public.kids where id = $1', [gone]))
    expect(await pairs()).toEqual({ [keep]: 'Ana' })
  })
})

describe.runIf(mdl)('Riwayat gembala', () => {
  it('GB-8 mencatat mulai, pindah, dan dilepas, beserta akun yang mengubah', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [a, b] = [await kid('Andi'), await kid('Budi')]
    await change(ana, [a, b])
    await change(beni, [a])
    await change(beni, [], [a])
    expect((await history(a)).map(({ from, to, cause }) => [from, to, cause])).toEqual([['Beni', null, 'manual'], ['Ana', 'Beni', 'manual'], [null, 'Ana', 'manual']])
    expect(await history()).toHaveLength(4)
    expect((await history())[0]).toMatchObject({ kid_id: a, name: 'Andi', by: 'Galuh', actor_role: 'superadmin' })
  })
  it('GB-8 tetap terbaca setelah nama kakak atau anaknya diganti atau dihapus', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const a = await kid('Andi')
    await change(ana, [a])
    await change(beni, [a])
    await t.query("update public.helpers set name = 'Beni Santoso' where id = $1", [beni])
    await t.query("update public.kids set name = 'Andi Wijaya' where id = $1", [a])
    await runAs(t, superadmin.id, (tx) => tx.query('delete from public.helpers where id = $1', [ana]))
    expect((await history(a)).map(({ name, from, to }) => [name, from, to])).toEqual([['Andi Wijaya', 'Ana', 'Beni Santoso'], ['Andi Wijaya', null, 'Ana']])
    await runAs(t, superadmin.id, (tx) => tx.query('delete from public.kids where id = $1', [a]))
    expect((await history())[0]).toMatchObject({ kid_id: null, name: 'Andi Wijaya', from: 'Beni Santoso', to: null, cause: 'anak_dihapus' })
  })
  it('GB-7 dan GB-8 penggabungan data dobel ikut tercatat', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [keep, double, other] = [await kid('Kezia Gunardi'), await kid('Kezia Gunadi'), await kid('Kezia G')]
    await change(ana, [double])
    await change(beni, [other])
    for (const remove of [double, other]) await call(superadmin.id, 'public.merge_kids($1, $2, 0, 0)', [keep, remove])
    expect((await history()).slice(0, 3).map(({ name, from, to, cause }) => [name, from, to, cause])).toEqual([
      ['Kezia G', 'Beni', null, 'digabung'],
      ['Kezia Gunardi', null, 'Ana', 'digabung'],
      ['Kezia Gunadi', 'Ana', null, 'digabung'],
    ])
    expect(await pairs()).toEqual({ [keep]: 'Ana' })
  })
})

describe.runIf(mdl)('Anak yang digembalakan', () => {
  it('GB-3 setiap akun hanya melihat anaknya sendiri', async () => {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [a, b, c] = [await kid('Andi'), await kid('Budi'), await kid('Citra')]
    expect(await mine(pembina.id)).toEqual({ linked: false, through: null, kids: [] })
    await link(pembina.id, ana)
    await link(superadmin.id, beni)
    await change(ana, [c, a])
    await change(beni, [b])
    expect(await mine(pembina.id)).toMatchObject({ linked: true, kids: [{ name: 'Andi' }, { name: 'Citra' }] })
    expect(await mine(superadmin.id)).toMatchObject({ linked: true, kids: [{ name: 'Budi' }] })
    await expect(mine(baru.id)).rejects.toThrow('tidak_punya_akses')
  })

  /** Ana: Andi 8 tahun dan Budi 5 tahun, Citra tanpa tanggal lahir. */
  async function family() {
    const [ana, beni] = [await helper('Ana'), await helper('Beni')]
    const [a, b, c, other] = [await kid('Andi', '2018-12-20'), await kid('Budi', '2020-12-21'), await kid('Citra', null, '2026-12-10'), await kid('Dito', '2010-01-01')]
    await service('Ibadah Pagi', '2026-12-06', '07:30', [a, b, other])
    await service('Ibadah Siang', '2026-12-06', '11:30', [a])
    await service('Ibadah Pagi', '2026-12-13', '07:30', [a, other])
    await service('Ibadah Siang', '2026-12-13', '11:30', [a, c])
    await service('Ibadah Pagi', '2026-12-20', '08:00', [a])
    await change(ana, [a, b, c])
    return { ana, beni, a, b, c, other }
  }
  it('GB-4 rata-rata umur, ibadah yang dihadiri, dan persen hadir setiap kakak', async () => {
    const { ana, beni, other } = await family()
    const all = await overview()
    expect(all).toEqual({
      through: '2026-12-20',
      helpers: [
        {
          id: ana, name: 'Ana', active: true, kids: 3, aged: 2, average_age: 6.5,
          // 07.30 tiga kali, 08.00 sekali, 11.30 tiga kali.
          average_time: '09:17',
          // Andi 3 dari 3 hari, Budi 1 dari 3, Citra 1 dari 2 sejak terdaftar.
          present: 5, possible: 8,
          // Jam yang paling sering dihadiri: 07.30 tiga kali, 08.00 sekali.
          services: [{ name: 'Ibadah Pagi', time: '07:30', attendance: 4 }, { name: 'Ibadah Siang', time: '11:30', attendance: 3 }],
        },
        { id: beni, name: 'Beni', active: true, kids: 0, aged: 0, average_age: null, average_time: null, present: 0, possible: 0, services: [] },
      ],
      unassigned: [{ id: other, name: 'Dito', birth_date: '2010-01-01' }],
    })
    const detail = await call<{ helper: Numbers; kids: Kid[] }>(superadmin.id, 'public.helper_flock($1)', [ana])
    expect(detail.helper).toEqual(all.helpers[0])
    expect(detail.kids.map(({ name, present, possible, last, usual }) => [name, present, possible, last, usual])).toEqual([
      ['Andi', 3, 3, '2026-12-20', { name: 'Ibadah Pagi', time: '07:30' }],
      ['Budi', 1, 3, '2026-12-06', { name: 'Ibadah Pagi', time: '07:30' }],
      ['Citra', 1, 2, '2026-12-13', { name: 'Ibadah Siang', time: '11:30' }],
    ])
    expect(await call(superadmin.id, 'public.helper_flock($1)', ['00000000-0000-4000-8000-000000000000'])).toBeNull()
  })
  it('GB-5 semua tahun dihitung sejak anak terdaftar', async () => {
    const ana = await helper('Ana')
    const a = await kid('Andi', null, '2025-11-01')
    await service('Ibadah Pagi', '2025-11-02', '07:30', [a])
    await service('Ibadah Pagi', '2025-11-09', '07:30', [a])
    await service('Ibadah Siang', '2026-12-13', '11:30', [a])
    await service('Ibadah Siang', '2026-12-20', '11:30', [])
    await change(ana, [a])
    expect((await overview()).helpers).toMatchObject([{
      present: 3, possible: 4, average_time: '08:50',
      services: [{ name: 'Ibadah Pagi', attendance: 2 }, { name: 'Ibadah Siang', attendance: 1 }],
    }])
  })
  it('GB-5 hari yang absennya masih dibuka belum dihitung', async () => {
    const { ana, c } = await family()
    await t.query(`insert into public.attendance (service_id, kid_id, method, attended_at)
      select id, $1, 'Manual', '2026-12-20 08:00+07' from public.services where service_date = '2026-12-20'`, [c])
    await clock(t, '2026-12-20 09:00+07')
    expect(await overview()).toMatchObject({
      through: '2026-12-13',
      helpers: [{ id: ana, present: 4, possible: 5, average_time: '09:30', services: [{ name: 'Ibadah Pagi', attendance: 3 }, { name: 'Ibadah Siang', attendance: 3 }] }, {}],
    })
    // Terakhir hadir tetap memakai absen hari ini.
    await link(pembina.id, ana)
    expect((await mine(pembina.id)).kids[0]).toMatchObject({ name: 'Andi', present: 2, possible: 2, last: '2026-12-20' })
    expect((await mine(pembina.id)).kids[2]).toMatchObject({ name: 'Citra', present: 1, usual: { name: 'Ibadah Siang' }, last: '2026-12-20' })
  })
})
