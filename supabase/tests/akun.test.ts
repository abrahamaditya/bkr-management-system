// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import accounts from '../local/accounts.json' with { type: 'json' }
import { runAs } from '../local/database'
import { openDatabase, type TestDatabase, type Who } from './harness'

interface Account {
  id: string
  me: boolean
  status: string
  role: string
  email: string
  full_name: string
  nickname: string
  birth_date: string
  address: string
  approved: boolean
  helper_id: string | null
  helper_name: string | null
}

const { pembina, superadmin, baru, menunggu } = accounts
let base: TestDatabase
beforeAll(async () => {
  base = await openDatabase(__BRANCH__)
})
let t: TestDatabase['db']
beforeEach(async () => {
  await t?.close()
  t = (await base.db.clone()) as PGlite
})

const call = async <T = null>(userId: string | null, sql: string, params: unknown[] = []) =>
  runAs(t, userId, async (tx) => (await tx.query<{ r: T }>(`select ${sql} as r`, params)).rows[0]!.r)
const register = (userId: string, name = 'Nathania Pramesti', nickname = 'Nia', birth: string | null = '1999-08-17', address = 'Jl. Contoh No. 7') =>
  call(userId, 'public.register_account($1, $2, $3, $4)', [name, nickname, birth, address])
const mine = (userId: string) => call<Record<string, unknown> | null>(userId, 'public.my_account()')
const list = () => call<Account[]>(superadmin.id, 'public.account_list()')
const account = async (id: string) => (await list()).find((item) => item.id === id)!
const approve = (id: string, { role = 'pembina', helper = null as string | null, name = 'Nia' as string | null, by = superadmin.id } = {}) =>
  call(by, 'public.approve_account($1, $2, $3, $4)', [id, role, helper, name])
const addHelper = async (name: string, birth: string | null = null) =>
  (await t.query<{ id: string }>('insert into public.helpers (name, birth_date) values ($1, $2) returning id', [name, birth])).rows[0]!.id
const kids = async (userId: string) =>
  runAs(t, userId, async (tx) => (await tx.query<{ n: number }>('select count(*)::int as n from public.kids')).rows[0]!.n)

describe('Akun baru', () => {
  beforeEach(async () => {
    await t.exec("insert into public.kids (name) values ('Anak Satu')")
  })

  it('AK-9 data diri tersimpan, tetapi datanya belum terbuka sampai disetujui', async () => {
    expect(await mine(baru.id)).toBeNull()
    await register(baru.id)
    expect(await mine(baru.id)).toEqual({
      status: 'menunggu', role: 'pembina', full_name: 'Nathania Pramesti', nickname: 'Nia', birth_date: '1999-08-17',
      address: 'Jl. Contoh No. 7', welcomed: false,
    })
    expect(await kids(baru.id)).toBe(0)
    expect(await call(baru.id, 'public.app_context()')).toMatchObject({ scopes: null, pending_accounts: null })
    for (const sql of ['public.today_overview()', "public.kid_list('2026')"]) {
      const answer = await call<unknown>(baru.id, sql).catch(() => null)
      expect(JSON.stringify(answer) ?? '').not.toContain('Anak Satu')
    }
    await approve(baru.id)
    expect(await kids(baru.id)).toBe(1)
  })
  it('AK-9 selama menunggu, datanya bisa diperbaiki', async () => {
    await register(baru.id)
    await register(baru.id, 'Nathania  Pramesti Wijaya ', 'Kak Nath')
    expect(await mine(baru.id)).toMatchObject({ full_name: 'Nathania Pramesti Wijaya', nickname: 'Nath' })
    expect((await list()).filter((item) => item.id === baru.id)).toHaveLength(1)
  })
  it.each([['kak nia', 'nia'], ['Kakak Nia', 'Nia'], ['Kaka', 'Kaka'], ['  KAK   Nia ', 'Nia']])('nama panggilan "%s" disimpan sebagai "%s"', async (typed, saved) => {
    await register(baru.id, 'Nathania Pramesti', typed)
    expect(await mine(baru.id)).toMatchObject({ nickname: saved })
  })
  it('AK-9 semua isian wajib', async () => {
    await expect(register(baru.id, ' ')).rejects.toThrow('data_diri_belum_lengkap')
    await expect(register(baru.id, 'Nathania', 'Kak ')).rejects.toThrow('data_diri_belum_lengkap')
    await expect(register(baru.id, 'Nathania', ' ')).rejects.toThrow('data_diri_belum_lengkap')
    await expect(register(baru.id, 'Nathania', 'Nia', null)).rejects.toThrow('data_diri_belum_lengkap')
    await expect(register(baru.id, 'Nathania', 'Nia', '1999-08-17', '')).rejects.toThrow('data_diri_belum_lengkap')
    await expect(register(baru.id, 'Nathania', 'Nia', '2999-01-01')).rejects.toThrow('tanggal_lahir_di_masa_depan')
  })
  it('hanya akun Google yang bisa mendaftar', async () => {
    for (const providers of ['["email"]', '["email", "google"]']) {
      await t.query('update auth.users set raw_app_meta_data = $2 where id = $1', [baru.id, `{"providers": ${providers}}`])
      await expect(register(baru.id)).rejects.toThrow('bukan_akun_google')
    }
    await expect(register(null as never)).rejects.toThrow(/permission denied/)
  })
  it('akun yang sudah aktif atau ditutup tidak bisa mengirim data diri lagi', async () => {
    await expect(register(pembina.id)).rejects.toThrow('akun_sudah_terdaftar')
    await call(superadmin.id, 'public.set_account_open($1, false)', [pembina.id])
    await expect(register(pembina.id)).rejects.toThrow('akun_sudah_terdaftar')
  })
  it('halaman sambutan hanya sekali, dan hanya setelah disetujui', async () => {
    await register(baru.id)
    await call(baru.id, 'public.finish_welcome()')
    expect(await mine(baru.id)).toMatchObject({ welcomed: false })
    await approve(baru.id)
    expect(await mine(baru.id)).toMatchObject({ status: 'aktif', welcomed: false })
    await call(baru.id, 'public.finish_welcome()')
    expect(await mine(baru.id)).toMatchObject({ welcomed: true })
  })
})

describe('AK-12 superadmin pertama', () => {
  beforeEach(() => t.exec('delete from public.profiles'))
  it('pemilik email yang didaftarkan langsung menjadi superadmin', async () => {
    await t.query('update auth.users set email = $2 where id = $1', [superadmin.id, superadmin.email.toUpperCase()])
    await register(superadmin.id)
    expect(await mine(superadmin.id)).toMatchObject({ status: 'aktif', role: 'superadmin' })
  })
  it('email lain tetap menunggu, walaupun belum ada superadmin', async () => {
    await register(baru.id)
    expect(await mine(baru.id)).toMatchObject({ status: 'menunggu', role: 'pembina' })
  })
  it('tidak berlaku lagi setelah cabang punya superadmin', async () => {
    await t.query(
      `insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address) values ($1, 'superadmin', 'aktif', 'A', 'A', '1990-01-01', 'A')`,
      [pembina.id],
    )
    await register(superadmin.id)
    expect(await mine(superadmin.id)).toMatchObject({ status: 'menunggu', role: 'pembina' })
  })
  it('wajib diisi saat database dibuat', async () => {
    await t.exec('delete from public.app_settings; delete from private.first_superadmin; delete from public.periods')
    await expect(t.query('select private.setup_branch($1, $2, $3)', [__BRANCH__, __BRANCH__ === 'arcadia' ? '2025-26' : null, null])).rejects.toThrow(/wajib diisi/)
  })
})

describe('Mengatur akun', () => {
  beforeEach(() => register(menunggu.id, 'Jesslyn Ardiwinata', 'Jess', '1998-02-03'))

  it.each([
    ['pembina', pembina.id, 'khusus_superadmin'],
    ['akun yang menunggu', menunggu.id, 'khusus_superadmin'],
    ['akun baru', baru.id, 'khusus_superadmin'],
  ] as [string, string, string][])('AK-10 %s tidak bisa melihat atau mengatur akun', async (_, who, reason) => {
    await expect(call(who, 'public.account_list()')).rejects.toThrow(reason)
    await expect(approve(menunggu.id, { by: who })).rejects.toThrow(reason)
    await expect(call(who, "public.change_account($1, 'superadmin', null)", [pembina.id])).rejects.toThrow(reason)
    await expect(call(who, 'public.set_account_open($1, false)', [superadmin.id])).rejects.toThrow(reason)
  })
  it('AK-13 tabel akun tidak bisa dibaca langsung, bahkan oleh superadmin', async () => {
    for (const who of ['pembina', 'superadmin'] as Who[]) {
      await expect(base.as(who, 'select * from public.profiles')).rejects.toThrow(/permission denied/)
      await expect(base.as(who, 'select * from private.first_superadmin')).rejects.toThrow(/permission denied/)
    }
  })
  it('superadmin melihat jumlah yang menunggu, pembina tidak', async () => {
    expect(await call(superadmin.id, 'public.app_context()')).toMatchObject({ pending_accounts: 1 })
    expect(await call(pembina.id, 'public.app_context()')).toMatchObject({ pending_accounts: null })
  })
  it('PB-6 menyetujui dengan data pembina baru', async () => {
    await approve(menunggu.id, { name: 'Jess' })
    const { rows } = await t.query("select name, nickname, birth_date::text, active from public.helpers where name = 'Jess'")
    expect(rows).toEqual([{ name: 'Jess', nickname: 'Jess', birth_date: '1998-02-03', active: true }])
    expect(await account(menunggu.id)).toMatchObject({ status: 'aktif', role: 'pembina', helper_name: 'Jess', approved: true, me: false, email: menunggu.email })
  })
  it('PB-6 menyetujui dengan data pembina yang sudah ada hanya melengkapi tanggal lahir dan nama panggilan yang kosong', async () => {
    const empty = await addHelper('Jesslyn A')
    await approve(menunggu.id, { helper: empty, name: null, role: 'superadmin' })
    expect(await account(menunggu.id)).toMatchObject({ role: 'superadmin', helper_id: empty })
    const known = await addHelper('Nia', '1990-01-01')
    await t.query("update public.helpers set nickname = 'Ninia' where id = $1", [known])
    await register(baru.id)
    await approve(baru.id, { helper: known, name: null })
    const { rows } = await t.query('select birth_date::text, nickname from public.helpers where id = any ($1) order by birth_date', [[empty, known]])
    expect(rows).toEqual([{ birth_date: '1990-01-01', nickname: 'Ninia' }, { birth_date: '1998-02-03', nickname: 'Jess' }])
  })
  it('PB-6 satu data pembina tidak bisa dipakai dua akun, dan persetujuannya batal seluruhnya', async () => {
    const helper = await addHelper('Jesslyn A')
    await approve(menunggu.id, { helper, name: null })
    await register(baru.id)
    await expect(approve(baru.id, { helper, name: null })).rejects.toThrow(/profiles_one_per_helper/)
    await expect(approve(baru.id, { name: 'jesslyn a' })).rejects.toThrow(/helpers_no_duplicate/)
    expect(await mine(baru.id)).toMatchObject({ status: 'menunggu' })
  })
  it('akun yang sudah disetujui tidak bisa disetujui dua kali', async () => {
    await approve(menunggu.id, { name: 'Jess' })
    await expect(approve(menunggu.id, { name: 'Jess Dua' })).rejects.toThrow('data_berubah')
    expect((await t.query("select 1 from public.helpers where name = 'Jess Dua'")).rows).toEqual([])
  })
  it('AK-10 mengganti peran langsung berlaku dan tercatat', async () => {
    await call(superadmin.id, "public.change_account($1, 'superadmin', null)", [pembina.id])
    expect(await call<Account[]>(pembina.id, 'public.account_list()')).toHaveLength(3)
    await call(pembina.id, "public.change_account($1, 'pembina', null)", [superadmin.id])
    await expect(call(superadmin.id, 'public.account_list()')).rejects.toThrow('khusus_superadmin')
    const { rows } = await t.query("select detail from public.audit_log where action = 'peran_diubah' order by id")
    expect(rows).toEqual([
      { detail: { nama: pembina.name, dari: 'pembina', menjadi: 'superadmin' } },
      { detail: { nama: superadmin.name, dari: 'superadmin', menjadi: 'pembina' } },
    ])
  })
  it('AK-14 superadmin tidak bisa menurunkan atau menutup akunnya sendiri', async () => {
    await expect(call(superadmin.id, "public.change_account($1, 'pembina', null)", [superadmin.id])).rejects.toThrow('akun_sendiri')
    await expect(call(superadmin.id, 'public.set_account_open($1, false)', [superadmin.id])).rejects.toThrow('akun_sendiri')
    const helper = await addHelper('Galuh')
    await call(superadmin.id, "public.change_account($1, 'superadmin', $2)", [superadmin.id, helper])
    expect(await account(superadmin.id)).toMatchObject({ helper_name: 'Galuh', me: true })
  })
  it('AK-11 akun yang ditutup langsung kehilangan akses, dan dibuka lagi sebagai pembina', async () => {
    await t.exec("insert into public.kids (name) values ('Anak Satu')")
    await call(superadmin.id, "public.change_account($1, 'superadmin', null)", [pembina.id])
    await call(superadmin.id, 'public.set_account_open($1, false)', [pembina.id])
    expect(await kids(pembina.id)).toBe(0)
    await expect(call(pembina.id, 'public.account_list()')).rejects.toThrow('khusus_superadmin')
    await expect(call(superadmin.id, 'public.set_account_open($1, false)', [pembina.id])).rejects.toThrow('data_berubah')
    await call(superadmin.id, 'public.set_account_open($1, true)', [pembina.id])
    expect(await kids(pembina.id)).toBe(1)
    expect(await account(pembina.id)).toMatchObject({ status: 'aktif', role: 'pembina' })
  })
  it('AK-11 permintaan yang ditolak bisa dibuka lagi, dan tetap harus disetujui', async () => {
    await call(superadmin.id, 'public.set_account_open($1, false)', [menunggu.id])
    expect(await mine(menunggu.id)).toMatchObject({ status: 'nonaktif' })
    await expect(approve(menunggu.id)).rejects.toThrow('data_berubah')
    await call(superadmin.id, 'public.set_account_open($1, true)', [menunggu.id])
    expect(await mine(menunggu.id)).toMatchObject({ status: 'menunggu' })
  })
  it('menghapus data pembina tidak menghapus akunnya', async () => {
    const helper = await addHelper('Jess')
    await approve(menunggu.id, { helper, name: null })
    await t.query('delete from public.helpers where id = $1', [helper])
    expect(await account(menunggu.id)).toMatchObject({ status: 'aktif', helper_id: null })
  })
})

describe('JD-10 Jadwal saya', () => {
  interface MyRoster { linked: boolean; days: { day: string; leave: boolean; dress_code: string | null; tasks: { service: string; time: string; name: string }[] }[] }
  const roster = (id: string) => call<MyRoster>(id, 'public.my_roster()')

  it.runIf(__BRANCH__ === 'arcadia')('tidak ada di Arcadia', async () => {
    await expect(roster(pembina.id)).rejects.toThrow('jadwal_tidak_tersedia')
  })
  it.runIf(__BRANCH__ === 'mdl')('berisi tugas sendiri mulai hari ini, urut tanggal dan jam', async () => {
    expect(await roster(pembina.id)).toEqual({ linked: false, days: [] })
    const [me, other] = [await addHelper('Aurel'), await addHelper('Lain')]
    await call(superadmin.id, "public.change_account($1, 'pembina', $2)", [pembina.id, me])
    const today = (await t.query<{ today: string }>('select private.today()::text as today')).rows[0]!.today
    const add = (block: string, task: string, helper: string, days: number) =>
      t.query(
        `insert into public.roster_entries (row_id, day, helper_id) select r.id, $1::date + $2::int, $3 from public.roster_rows r
         join public.roster_blocks b on b.id = r.block_id where b.name = $4 and r.name = $5`,
        [today, days, helper, block, task],
      )
    const months = "select distinct date_trunc('month', d)::date, now() from generate_series($1::timestamp, $1::timestamp + interval '7 days', interval '1 day') d"
    await t.query(`insert into public.roster_publications (month, published_at) ${months}`, [today])
    await add('Ibadah Reguler III', 'WL 1', me, 0)
    await add('Ibadah Reguler I', 'Doper', me, 0)
    await add('Ibadah Reguler I', 'WL 1', other, 0)
    await add('Ibadah Reguler I', 'WL 1', me, -1)
    await add('Ibadah Reguler II', 'WL 1', me, 7)
    await t.query("insert into public.helper_leaves values ($1, $2::date + 14)", [me, today])
    await t.query("insert into public.roster_days (day, dress_code) values ($1, 'Putih')", [today])
    const { linked, days } = await roster(pembina.id)
    expect(linked).toBe(true)
    expect(days.map((day) => [day.leave, day.dress_code, day.tasks.map((task) => `${task.service} ${task.time} ${task.name}`)])).toEqual([
      [false, 'Putih', ['Ibadah Reguler I 07:30 Doper', 'Ibadah Reguler III 11:30 WL 1']],
      [false, null, ['Ibadah Reguler II 09:30 WL 1']],
      [true, null, []],
    ])
    await expect(roster(baru.id)).rejects.toThrow('tidak_punya_akses')
  })
})
