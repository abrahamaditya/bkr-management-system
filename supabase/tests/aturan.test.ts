// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const branch = __BRANCH__
const arcadia = branch === 'arcadia'
let t: TestDatabase
beforeAll(async () => {
  t = await openDatabase(branch)
}, 60_000)

const count = async (table: string, where = 'true', params: unknown[] = []) =>
  (await t.db.query<{ n: number }>(`select count(*)::int as n from public.${table} where ${where}`, params)).rows[0]!.n

describe('Akses', () => {
  const tables = ['kids', 'services', 'attendance', 'periods', 'kid_points', 'audit_log', 'app_settings', 'profiles']
  it.each(tables)('tanpa login tidak bisa membaca %s', async (table) => {
    await expect(t.as('anon', `select * from public.${table}`)).rejects.toThrow(/permission denied/)
  })
  it('akun tanpa peran tidak melihat dan tidak bisa mengubah apa pun', async () => {
    const kid = await t.addKid('Anak Akses')
    const service = await t.addService('Kegiatan Akses')
    for (const table of ['kids', 'services', 'attendance', 'periods', 'kid_points', 'audit_log'])
      expect((await t.as('stranger', `select * from public.${table}`)).rows).toEqual([])
    await expect(t.as('stranger', 'select * from public.profiles')).rejects.toThrow(/permission denied/)
    await expect(t.as('stranger', `insert into public.kids (name) values ('x')`)).rejects.toThrow(/row-level security/)
    await expect(t.record(service, kid, 'Manual', 0, 'stranger')).rejects.toThrow('tidak_punya_akses')
    await expect(t.as('stranger', 'select public.cancel_attendance($1, $2)', [service, kid])).rejects.toThrow('tidak_punya_akses')
    await expect(t.as('stranger', `select public.close_period('2025-26')`)).rejects.toThrow('khusus_superadmin')
    await expect(t.as('stranger', `select public.adjust_points($1, '2025-26', 'hafalan', 10)`, [kid])).rejects.toThrow('tidak_punya_akses')
    await expect(t.as('stranger', `select public.set_gemar($1, '2025-26', 'Rajin')`, [kid])).rejects.toThrow('tidak_punya_akses')
  })
  it('tanpa login hanya bisa menanyakan nama cabang', async () => {
    expect((await t.one<{ b: string }>('anon', 'select public.app_branch() as b')).b).toBe(branch)
    await expect(t.as('anon', `select public.close_period('2025-26')`)).rejects.toThrow(/permission denied/)
    await expect(t.as('anon', `select public.record_attendance(gen_random_uuid(), 'ABCD-1234', 'Manual')`)).rejects.toThrow(/permission denied/)
  })
  it.each(['pembina', 'superadmin'] as Who[])('%s tidak bisa menulis absen, poin, periode, dan peran langsung ke tabel', async (who) => {
    const kid = await t.addKid('Anak Langsung')
    const service = await t.addService(`Kegiatan Langsung ${who}`)
    for (const sql of [
      `insert into public.attendance (service_id, kid_id, method) values ('${service}', '${kid}', 'Manual')`,
      `delete from public.attendance`,
      `insert into public.kid_points (kid_id, period, hafalan) values ('${kid}', '2025-26', 1000)`,
      `update public.kid_points set hafalan = 1000`,
      `insert into public.periods (name, is_active) values ('2030-31', false)`,
      `update public.periods set is_active = false`,
      `update public.profiles set role = 'superadmin'`,
      `delete from public.audit_log`,
      `insert into public.kids (id, name) values ('AAAA-0001', 'x')`,
      `insert into public.services (name, service_date, start_time, period) values ('x', '2026-01-01', '09:00', '2025-26')`,
      `select private.setup_branch('mdl', null, 'orang@contoh.test')`,
      `select private.add_points(array['${kid}'], '2025-26', 'hafalan', 500)`,
    ])
      await expect(t.as(who, sql), sql).rejects.toThrow(/permission denied/)
  })
  it('AK-5 hanya superadmin yang bisa menghapus anak dan kegiatan', async () => {
    const kid = await t.addKid('Anak Hapus')
    const service = await t.addService('Kegiatan Hapus')
    await t.as('pembina', 'delete from public.kids where id = $1', [kid])
    await t.as('pembina', 'delete from public.services where id = $1', [service])
    expect([await count('kids', 'id = $1', [kid]), await count('services', 'id = $1', [service])]).toEqual([1, 1])
    await t.as('superadmin', 'delete from public.kids where id = $1', [kid])
    await t.as('superadmin', 'delete from public.services where id = $1', [service])
    expect([await count('kids', 'id = $1', [kid]), await count('services', 'id = $1', [service])]).toEqual([0, 0])
  })
  it('catatan perubahan hanya dibaca superadmin', async () => {
    expect((await t.as('pembina', 'select * from public.audit_log')).rows).toEqual([])
    expect((await t.as('superadmin', 'select * from public.audit_log')).rows.length).toBeGreaterThan(0)
  })
})

describe('Anak', () => {
  it('AN-3 dan AN-7 cukup nama, ID dibuat database dan tetap', async () => {
    const id = await t.addKid('  Nama Saja  ')
    expect(id).toMatch(/^[A-Z]{4}-\d{4}$/)
    expect((await t.one('pembina', 'select name from public.kids where id = $1', [id])).name).toBe('Nama Saja')
    await expect(t.addKid('   ')).rejects.toThrow(/kids_name_check/)
    await expect(t.db.query(`update public.kids set id = 'ZZZZ-9999' where id = $1`, [id])).rejects.toThrow('id_anak_tetap')
  })
  it('AN-7 ID baru tidak pernah sama dengan ID yang sudah atau pernah dipakai', async () => {
    // Dengan setseed, acakan berikutnya selalu sama, jadi ID yang sama pasti terpilih lagi.
    const add = async (name: string) => {
      await t.db.query('select setseed(0.25)')
      return t.addKid(name)
    }
    const first = await add('Pemilik ID')
    const second = await add('Acakan Sama')
    expect(second).not.toBe(first)
    // Yang sudah dihapus: kartunya mungkin masih beredar.
    await t.as('superadmin', 'delete from public.kids where id = $1', [first])
    const third = await add('Sesudah Dihapus')
    expect([first, second]).not.toContain(third)
    // Yang sudah digabung ke data lain.
    await t.as('superadmin', 'select public.merge_kids($1, $2, 0, 0)', [third, second])
    expect(await count('kids', 'id = $1', [second])).toBe(0)
    expect([first, second, third]).not.toContain(await add('Sesudah Digabung'))
  })
  it('AN-7 ID yang sedang dipakai mendaftar dikunci sampai tersimpan', async () => {
    const locks = await t.db.transaction(async (db) => {
      await db.query('select private.new_kid_id()')
      return (await db.query<{ n: number }>(`select count(*)::int as n from pg_locks where locktype = 'advisory'`)).rows[0]!.n
    })
    expect(locks).toBe(1)
  })
  it('AN-5 tanggal lahir antara tahun 2000 dan hari ini', async () => {
    const add = (sql: string) => t.as('pembina', `insert into public.kids (name, birth_date) values ('Lahir', ${sql})`)
    await expect(add(`'1999-12-31'`)).rejects.toThrow(/birth_date/)
    await expect(add(`(now() at time zone 'Asia/Jakarta')::date + 1`)).rejects.toThrow('tanggal_lahir_di_masa_depan')
    await add(`(now() at time zone 'Asia/Jakarta')::date`)
    await add(`'2000-01-01'`)
  })
  it('AN-6 nomor HP hanya angka, kosong disimpan sebagai tidak ada', async () => {
    await expect(t.as('pembina', `insert into public.kids (name, mobile) values ('HP', '0812-3')`)).rejects.toThrow(/mobile/)
    const row = await t.one('pembina', `insert into public.kids (name, mobile, school) values ('HP', ' ', '') returning mobile, school`)
    expect(row).toEqual({ mobile: null, school: null })
  })
  it('AN-2 grup hanya di Arcadia dan hanya empat pilihan', async () => {
    const add = (group: string) => t.as('pembina', `insert into public.kids (name, group_name) values ('Grup', $1)`, [group])
    if (arcadia) await add('Joyful')
    else await expect(add('Joyful')).rejects.toThrow('grup_tidak_valid')
    await expect(add('Lain')).rejects.toThrow('grup_tidak_valid')
  })
  it('X-10 grup lama bertahan saat data lain diubah', async () => {
    const id = await t.addKid('Grup Lama')
    await t.db.exec(`alter table public.kids disable trigger kids_before_write;
      update public.kids set group_name = 'Grup 2019' where id = '${id}';
      alter table public.kids enable trigger kids_before_write;`)
    await t.as('pembina', `update public.kids set school = 'SD Baru' where id = $1`, [id])
    expect((await t.one('pembina', 'select group_name from public.kids where id = $1', [id])).group_name).toBe('Grup 2019')
  })
  it('KR-2 status diambil butuh kartu yang sudah dicetak, status cetak tidak bisa dikirim aplikasi', async () => {
    const id = await t.addKid('Kartu')
    const set = (who: Who, sql: string) => t.as(who, `update public.kids set ${sql} where id = $1`, [id])
    await expect(set('pembina', 'card_delivered = true')).rejects.toThrow(/kids_card_order/)
    for (const who of ['pembina', 'superadmin'] as const) {
      await expect(set(who, 'card_printed = true')).rejects.toThrow('permission denied')
      await expect(t.as(who, `insert into public.kids (name, card_printed) values ('Kartu', true)`)).rejects.toThrow('permission denied')
    }
    await t.db.query('update public.kids set card_printed = true where id = $1', [id])
    await set('pembina', 'card_delivered = true')
  })
  it('AN-9 menghapus anak menghapus data dan poinnya, sedangkan absen dan namanya tetap ada di ibadahnya', async () => {
    const [kid, other] = [await t.addKid('Anak Pergi'), await t.addKid('Anak Tetap')]
    await t.as('pembina', `update public.kids set birth_date = '2018-03-04', address = 'Jl. Rahasia 9', mobile = '081200001111', guardian_name = 'Ibu Rahasia' where id = $1`, [kid])
    const service = await t.addService('Kegiatan Anak Pergi')
    for (const id of [kid, other]) await t.record(service, id)
    await t.as('superadmin', 'delete from public.kids where id = $1', [kid])
    expect([await count('kids', 'id = $1', [kid]), await count('attendance', 'service_id = $1', [service]), await count('kid_points', 'kid_id = $1', [kid])]).toEqual([0, 2, 0])
    const { r } = await t.one<{ r: { service: { present: number }; present: { kid_id: string }[] } }>('pembina', 'select public.service_attendance($1) as r', [service])
    expect(r.service.present).toBe(2)
    expect(r.present.find((item) => item.kid_id === kid)).toMatchObject({ name: 'Anak Pergi', birth_date: '2018-03-04', former: true, method: 'Manual' })
    expect(r.present.find((item) => item.kid_id === other)).toMatchObject({ name: 'Anak Tetap', former: false })
    // Selain nama dan tanggal lahir, tidak ada yang tersisa.
    const { rows } = await t.db.query(`select to_jsonb(f) - 'deleted_at' as r from public.former_kids f where id = $1`, [kid])
    expect(rows).toEqual([{ r: { id: kid, name: 'Anak Pergi', birth_date: '2018-03-04' } }])
    // Kartunya tidak bisa dipakai lagi, dan absen lamanya tidak bisa dibatalkan.
    const next = await t.addService('Kegiatan Sesudahnya')
    expect(await t.record(next, kid)).toEqual({ result: 'unknown_kid' })
    await expect(t.as('pembina', 'select public.cancel_attendance($1, $2)', [service, kid])).rejects.toThrow('anak_tidak_ditemukan')
    expect((await t.one<{ r: boolean }>('pembina', 'select public.cancel_attendance($1, $2) as r', [next, kid])).r).toBe(false)
  })
  it('AN-9 kegiatan yang pernah dihadiri anak yang dihapus tetap bisa diubah dan dihapus', async () => {
    const [kid, other] = [await t.addKid('Anak Pergi Dua'), await t.addKid('Anak Tetap Dua')]
    const service = await t.addService('Kegiatan Diubah')
    for (const id of [kid, other]) await t.record(service, id)
    await t.as('superadmin', 'delete from public.kids where id = $1', [kid])
    await t.as('pembina', `update public.services set name = 'Menara Doa Diubah' where id = $1`, [service])
    if (arcadia) expect(await t.points(other)).toMatchObject({ kehadiran: 0, menara_doa: 10 })
    expect(await count('kid_points', 'kid_id = $1', [kid])).toBe(0)
    await t.as('superadmin', 'delete from public.services where id = $1', [service])
    // Namanya tidak disimpan lagi kalau semua ibadahnya sudah tidak ada.
    expect([await count('attendance', 'kid_id = $1', [kid]), await count('former_kids', 'id = $1', [kid])]).toEqual([0, 0])
    if (arcadia) expect(await t.points(other)).toMatchObject({ menara_doa: 0 })
  })
  it('AN-9 anak yang belum pernah hadir terhapus tanpa sisa, dan nama yang tersimpan hanya bisa dibaca petugas', async () => {
    const [never, kid] = [await t.addKid('Belum Pernah'), await t.addKid('Pernah')]
    await t.record(await t.addService('Kegiatan Pernah'), kid)
    for (const id of [never, kid]) await t.as('superadmin', 'delete from public.kids where id = $1', [id])
    const seen = async (who: Who) => (await t.as(who, 'select id from public.former_kids where id = any($1)', [[never, kid]])).rows
    expect(await seen('pembina')).toEqual([{ id: kid }])
    expect(await seen('stranger')).toEqual([])
    await expect(seen('anon')).rejects.toThrow('permission denied')
    for (const sql of [`insert into public.former_kids (id, name) values ('ZZZZ-0001', 'Karangan')`, `update public.former_kids set name = 'Lain'`, 'delete from public.former_kids'])
      await expect(t.as('superadmin', sql), sql).rejects.toThrow('permission denied')
    await expect(t.db.query(`insert into public.attendance (service_id, kid_id, method) select id, 'ZZZZ-0001', 'Manual' from public.services limit 1`)).rejects.toThrow('anak_tidak_ditemukan')
  })
  it('catatan perubahan anak hanya menyebut nama kolom', async () => {
    const id = await t.addKid('Catatan')
    await t.as('pembina', `update public.kids set address = 'Jl. Rahasia 9' where id = $1`, [id])
    const log = await t.one<{ detail: unknown; actor_role: string }>('superadmin', `select detail, actor_role from public.audit_log where action = 'anak_diubah' and subject = $1`, [id])
    expect(log).toEqual({ detail: { kolom: ['address'] }, actor_role: 'pembina' })
  })
})

describe('Kegiatan', () => {
  it('KG-1 nama wajib', async () => {
    await expect(t.addService('   ')).rejects.toThrow(/services_name_check/)
  })
  it('KG-4, KG-5, X-6 periode dan rentang ditentukan database', async () => {
    const row = await t.one('pembina', `insert into public.services (name, service_date, start_time) values ('Rentang', '2024-05-05', '09:00') returning period, scope`)
    expect(row).toEqual(arcadia ? { period: '2025-26', scope: '2025-26' } : { period: null, scope: '2024' })
  })
  it('KG-10 dan X-2 kegiatan yang sama ditolak, absen lama aman', async () => {
    const kid = await t.addKid('Anak Kembar')
    const id = await t.addService('Kegiatan Kembar')
    await t.record(id, kid)
    await expect(
      t.as('pembina', `insert into public.services (name, service_date, start_time) select ' kegiatan KEMBAR ', service_date, start_time from public.services where id = $1`, [id]),
    ).rejects.toThrow(/services_no_duplicate/)
    expect(await count('attendance', 'service_id = $1', [id])).toBe(1)
  })
  it('KG-8 menghapus kegiatan ikut menghapus absennya', async () => {
    const kid = await t.addKid('Anak Tetap')
    const id = await t.addService('Kegiatan Batal')
    await t.record(id, kid)
    await t.as('superadmin', 'delete from public.services where id = $1', [id])
    expect([await count('attendance', 'service_id = $1', [id]), await count('kids', 'id = $1', [kid])]).toEqual([0, 1])
  })
})

describe('Absen', () => {
  it('AB-1 batas waktunya tepat', async () => {
    const open = async (time: string) =>
      (await t.db.query<{ o: boolean }>(`select private.is_open('2026-12-27', '09:30', $1::timestamptz) as o`, [`2026-12-27T${time}+07:00`])).rows[0]!.o
    expect([await open('09:00:00'), await open('09:00:01'), await open('11:14:59'), await open('11:15:00')]).toEqual([false, true, true, false])
  })
  it('AB-1 dan X-3 database menolak absen di luar waktunya', async () => {
    const kid = await t.addKid('Anak Waktu')
    expect((await t.record(await t.addService('Nanti', 40), kid)).result).toBe('closed')
    expect((await t.record(await t.addService('Lewat', -110), kid)).result).toBe('closed')
    expect((await t.record(await t.addService('Segera', 20), kid)).result).toBe('recorded')
    expect(await count('attendance', 'kid_id = $1', [kid])).toBe(1)
  })
  it('AB-15 absen susulan hanya untuk kegiatan yang sudah ditutup, dan tetap sekali per anak', async () => {
    const kid = await t.addKid('Anak Susulan')
    const late = async (id: string) => (await t.record(id, kid, 'Manual', 0, 'pembina', true)).result
    const ended = await t.addService('Susulan', -110)
    expect(await late(await t.addService('Susulan Besok', 40))).toBe('closed')
    expect([await late(ended), await late(ended)]).toEqual(['recorded', 'already'])
    // Kegiatan yang sedang dibuka tetap bisa, misalnya kalau jam mulainya baru saja diubah.
    expect(await late(await t.addService('Susulan Kini'))).toBe('recorded')
    expect(await count('attendance', 'kid_id = $1', [kid])).toBe(2)
    if (arcadia) expect((await t.points(kid))!.kehadiran).toBe(20)
  })
  it('KG-11 tanda kehadiran tidak lengkap hanya untuk yang sudah ditutup, dan tercatat di riwayat', async () => {
    const mark = async (id: string, on: boolean) => {
      await t.as('pembina', 'update public.services set attendance_incomplete = $2 where id = $1', [id, on])
      return (await t.db.query<{ on: boolean }>('select attendance_incomplete as on from public.services where id = $1', [id])).rows[0]!.on
    }
    const [ended, live] = [await t.addService('Tanda Usai', -110), await t.addService('Tanda Kini')]
    expect([await mark(ended, true), await mark(live, true)]).toEqual([true, false])
    expect(await count('audit_log', `action = 'kehadiran_ditandai' and subject = $1`, [ended])).toBe(1)
    expect(await mark(ended, false)).toBe(false)
    expect(await count('audit_log', `action = 'kehadiran_ditandai' and subject = $1`, [ended])).toBe(2)
    await mark(ended, true)
    await t.as('pembina', `update public.services set service_date = service_date + 7 where id = $1`, [ended])
    expect((await t.db.query('select attendance_incomplete as on from public.services where id = $1', [ended])).rows).toEqual([{ on: false }])
  })
  it('AB-2, AB-3 sekali per kegiatan, boleh beberapa kegiatan sehari', async () => {
    const kid = await t.addKid('Anak Rajin')
    const a = await t.addService('Pagi A')
    const b = await t.addService('Pagi B')
    const first = await t.record(a, kid)
    const again = await t.record(a, kid, 'Manual', 0, 'superadmin')
    expect([first.result, again.result]).toEqual(['recorded', 'already'])
    expect(again.attended_at).toBe(first.attended_at)
    expect((await t.record(b, kid)).result).toBe('recorded')
    await expect(
      t.db.query(`insert into public.attendance (service_id, kid_id, method) values ($1, $2, 'Manual')`, [a, kid]),
    ).rejects.toThrow(/attendance_once/)
  })
  it('AB-6 scan QR hanya di MDL', async () => {
    const kid = await t.addKid('Anak Scan')
    const id = await t.addService('Kegiatan Scan')
    if (arcadia) await expect(t.record(id, kid, 'Scan QR')).rejects.toThrow('scan_tidak_tersedia')
    else expect((await t.record(id, kid, 'Scan QR')).result).toBe('recorded')
  })
  it('AB-8 cara absen lain ditolak, QR asing dilaporkan', async () => {
    const id = await t.addService('Kegiatan Asing')
    await expect(t.record(id, await t.addKid('Cara'), 'Tebak')).rejects.toThrow(/method/)
    expect((await t.record(id, 'ZZZZ-0000')).result).toBe('unknown_kid')
    expect((await t.record('00000000-0000-4000-8000-00000000dead', 'ZZZZ-0000')).result).toBe('unknown_service')
  })
  it('antrean offline memakai waktu saat absen dilakukan', async () => {
    const kid = await t.addKid('Anak Offline')
    const id = await t.addService('Kegiatan Offline', -110)
    expect((await t.record(id, kid, 'Manual', 0)).result).toBe('closed')
    const sent = await t.record(id, kid, 'Manual', 30 * 60)
    expect(sent.result).toBe('recorded')
    expect(Math.round((Date.now() - new Date(sent.attended_at!).getTime()) / 60_000)).toBe(30)
    await expect(t.record(id, kid, 'Manual', -5)).rejects.toThrow('waktu_absen_tidak_valid')
  })
  it('AB-9 bisa dibatalkan setelah waktu absen ditutup', async () => {
    const kid = await t.addKid('Anak Batal')
    const id = await t.addService('Kegiatan Usai', -110)
    await t.record(id, kid, 'Manual', 30 * 60)
    const cancel = () => t.one<{ ok: boolean }>('pembina', 'select public.cancel_attendance($1, $2) as ok', [id, kid])
    expect([(await cancel()).ok, (await cancel()).ok]).toEqual([true, false])
    expect(await count('audit_log', `action = 'absen_dibatalkan' and subject = $1`, [kid])).toBe(1)
  })
})

describe.skipIf(arcadia)('MDL tidak memakai poin dan periode', () => {
  it('absen tidak membuat poin', async () => {
    await t.record(await t.addService('Menara Doa'), await t.addKid('Anak MDL'))
    expect([await count('kid_points'), await count('periods')]).toEqual([0, 0])
  })
  it('fungsi poin dan periode menolak', async () => {
    const kid = await t.addKid('Anak MDL 2')
    await expect(t.as('pembina', `select public.adjust_points($1, '2026-27', 'hafalan', 10)`, [kid])).rejects.toThrow('periode_terkunci')
    await expect(t.as('superadmin', `select public.close_period('2026-27')`)).rejects.toThrow('periode_sudah_ditutup')
  })
})

describe.runIf(arcadia)('Poin Arcadia', () => {
  const adjust = (kid: string, category: string, delta: number, period = '2025-26') =>
    t.as('pembina', 'select public.adjust_points($1, $2, $3, $4)', [kid, period, category, delta])

  it('PO-2 dan PO-3 absen menambah 10, batal mengurangi 10 di kategori yang sama', async () => {
    const kid = await t.addKid('Poin Absen')
    const ibadah = await t.addService('Ibadah Anak Pagi')
    const doa = await t.addService('Menara Doa Pagi')
    await t.record(ibadah, kid)
    await t.record(ibadah, kid)
    await t.record(doa, kid)
    expect(await t.points(kid)).toMatchObject({ kehadiran: 10, menara_doa: 10, total: 20 })
    await t.as('pembina', 'select public.cancel_attendance($1, $2)', [doa, kid])
    expect(await t.points(kid)).toMatchObject({ kehadiran: 10, menara_doa: 0, total: 10 })
  })
  it('PO-4 mengubah nama memindahkan poin semua yang hadir, dua arah', async () => {
    const kids = [await t.addKid('Pindah 1'), await t.addKid('Pindah 2')]
    const id = await t.addService('Ibadah Pindah')
    for (const kid of kids) await t.record(id, kid)
    const rename = (name: string) => t.as('pembina', 'update public.services set name = $1 where id = $2', [name, id])
    await rename('Menara Doa Pindah')
    for (const kid of kids) expect(await t.points(kid)).toMatchObject({ kehadiran: 0, menara_doa: 10, total: 10 })
    await rename('Ibadah Pindah Lagi')
    for (const kid of kids) expect(await t.points(kid)).toMatchObject({ kehadiran: 10, menara_doa: 0, total: 10 })
  })
  it('KG-9 menghapus kegiatan mengurangi 10 poin setiap yang hadir', async () => {
    const kid = await t.addKid('Poin Hapus')
    const id = await t.addService('Ibadah Dihapus')
    await t.record(id, kid)
    await t.as('superadmin', 'delete from public.services where id = $1', [id])
    expect(await t.points(kid)).toMatchObject({ kehadiran: 0, total: 0 })
  })
  it('PO-5 dan PO-6 poin manual naik turun 10 dan berhenti di nol', async () => {
    const kid = await t.addKid('Poin Manual')
    for (const category of ['kehadiran', 'menara_doa', 'hafalan', 'jiwa_baru', 'aktivitas']) await adjust(kid, category, 10)
    expect(await t.points(kid)).toMatchObject({ total: 50 })
    await adjust(kid, 'hafalan', -10)
    await adjust(kid, 'hafalan', -10)
    expect(await t.points(kid)).toMatchObject({ hafalan: 0, total: 40 })
    await expect(adjust(kid, 'hafalan', 500)).rejects.toThrow('perubahan_poin_tidak_valid')
    await expect(adjust(kid, 'gemar', 10)).rejects.toThrow('perubahan_poin_tidak_valid')
  })
  it('PO-6 batal absen tidak membuat poin minus', async () => {
    const kid = await t.addKid('Poin Nol')
    const id = await t.addService('Ibadah Nol')
    await t.record(id, kid)
    await adjust(kid, 'kehadiran', -10)
    await t.as('pembina', 'select public.cancel_attendance($1, $2)', [id, kid])
    expect(await t.points(kid)).toMatchObject({ kehadiran: 0, total: 0 })
  })
  it('PO-7, PO-8, PO-9 GEMAR mengganti nilai, belum dinilai berbeda dari tidak pernah', async () => {
    const kid = await t.addKid('Gemar')
    const set = (value: string | null) => t.as('pembina', `select public.set_gemar($1, '2025-26', $2)`, [kid, value])
    await adjust(kid, 'aktivitas', 10)
    const totals: unknown[] = []
    for (const value of ['Sangat Rajin', 'Rajin', 'Kadang', 'Jarang', 'Tidak pernah', null]) {
      await set(value)
      const row = await t.points(kid)
      totals.push([row!.gemar, row!.total])
    }
    expect(totals).toEqual([['Sangat Rajin', 370], ['Rajin', 310], ['Kadang', 160], ['Jarang', 110], ['Tidak pernah', 10], [null, 10]])
    await expect(set('Lumayan')).rejects.toThrow(/gemar/)
  })
})

describe.runIf(arcadia)('Tutup periode Arcadia', () => {
  it('AK-6, PR-1 sampai PR-5', async () => {
    const kid = await t.addKid('Anak Periode')
    const id = await t.addService('Ibadah Periode Lama')
    await t.record(id, kid)
    const close = (who: Who, period = '2025-26') => t.one<{ p: string }>(who, 'select public.close_period($1) as p', [period])

    await expect(close('pembina')).rejects.toThrow('khusus_superadmin')
    // PR-8: ditutup setelah semua kegiatan selesai.
    const clock = (shift: string) =>
      t.db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select now() + interval '${shift}' $$`)
    await clock('3 hours')
    expect((await close('superadmin')).p).toBe('2026-27')
    await clock('0')
    await expect(close('superadmin')).rejects.toThrow('periode_sudah_ditutup')
    expect((await t.db.query('select name from public.periods where is_active')).rows).toEqual([{ name: '2026-27' }])

    // PR-3: periode lama tetap terbaca, periode baru dari nol.
    expect(await t.points(kid, '2025-26')).toMatchObject({ kehadiran: 10 })
    expect(await t.points(kid, '2026-27')).toBeNull()

    // PR-4
    const other = await t.addKid('Anak Periode 2')
    expect((await t.record(id, other)).result).toBe('locked')
    for (const [who, sql, params] of [
      ['pembina', 'select public.cancel_attendance($1, $2)', [id, kid]],
      ['pembina', `update public.services set name = 'Lain' where id = $1`, [id]],
      ['superadmin', 'delete from public.services where id = $1', [id]],
      ['pembina', `select public.adjust_points($1, '2025-26', 'hafalan', 10)`, [kid]],
      ['pembina', `select public.set_gemar($1, '2025-26', 'Rajin')`, [kid]],
    ] as [Who, string, unknown[]][])
      await expect(t.as(who, sql, params), sql).rejects.toThrow('periode_terkunci')

    // PR-5 dan KG-4
    await t.as('pembina', `update public.kids set school = 'SD Baru' where id = $1`, [kid])
    const next = await t.addService('Ibadah Periode Baru')
    await t.record(next, kid)
    expect(await t.points(kid, '2026-27')).toMatchObject({ kehadiran: 10, total: 10 })

    // AN-9: menghapus anak tetap boleh. Poin di periode lama ikut terhapus, sedangkan absennya tetap terhitung.
    const attended = await count('attendance', 'kid_id = $1', [kid])
    expect(attended).toBeGreaterThan(0)
    await t.as('superadmin', 'delete from public.kids where id = $1', [kid])
    expect(await count('kid_points', 'kid_id = $1', [kid])).toBe(0)
    expect(await count('attendance', 'kid_id = $1', [kid])).toBe(attended)
  })
})
