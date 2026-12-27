// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import accounts from '../local/accounts.json' with { type: 'json' }
import { openDatabase, type TestDatabase, type Who } from './harness'

const DEVICE = 'https://fcm.googleapis.com/fcm/send/contoh-1'
type Data = Record<string, unknown>
interface Notice {
  id: number
  kind: string
  key: string
  data: Data
  devices: { id: string; endpoint: string; silent: boolean }[]
}

let t: TestDatabase
let ids: Record<string, string>
const clock = (at: string) =>
  t.db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '${at}+07' $$`)
const helper = async (name: string, account?: 'pembina' | 'superadmin') => {
  const { rows } = await t.db.query<{ id: string }>('insert into public.helpers (name) values ($1) returning id', [name])
  if (account) await t.db.query('update public.profiles set helper_id = $1 where user_id = $2', [rows[0]!.id, accounts[account].id])
  return rows[0]!.id
}
/** Superadmin menaruh satu pembina di satu tugas. */
const assign = async (day: string, block: string, task: string, helperId: string | null) => {
  const { rows } = await t.db.query<{ id: string }>(
    'select r.id from public.roster_rows r join public.roster_blocks b on b.id = r.block_id where b.name = $1 and r.name = $2', [block, task])
  await t.as('superadmin', 'select public.set_roster_cell($1, $2, $3, $4)', [rows[0]!.id, day, helperId ? [helperId] : [], []])
}
const publish = (month = '2027-01') => t.as('superadmin', 'select public.publish_roster($1)', [month])
const news = async (month = '2027-01') => (await t.one<{ r: unknown[] }>('superadmin', 'select public.roster_news($1) as r', [month])).r
const register = (who: Who = 'pembina', endpoint = DEVICE) => t.as(who, "select public.save_push_device($1, 'kunci', 'rahasia', false, 'Chrome')", [endpoint])
const tick = () => t.db.exec('select private.notice_tick()')
const take = async () => (await t.db.query<{ r: Notice[] }>('select public.take_notices() as r')).rows[0]!.r
/** Mengambil lalu menandai semuanya terkirim. */
const send = async () => {
  const notices = await take()
  await t.db.query("select public.finish_notices($1, '{}')", [notices.map((notice) => notice.id)])
  return notices
}
const tasksOf = async (who: Who) =>
  (await t.one<{ r: { days: { day: string; tasks: { name: string; note: string }[] }[] } }>(who, 'select public.my_roster() as r')).r.days

describe.runIf(__BRANCH__ === 'mdl')('Jadwal terbit dan notifikasi', () => {
  beforeEach(async () => {
    t = await openDatabase('mdl')
    await clock('2026-12-28 10:00')
    ids = { kiki: await helper('Kiki Contoh', 'pembina'), sari: await helper('Sari Contoh', 'superadmin'), tono: await helper('Tono Contoh') }
    await assign('2027-01-03', 'Ibadah Reguler I', 'WL 1', ids.kiki!)
    await assign('2027-01-03', 'Ibadah Reguler II', 'Doper', ids.kiki!)
    await assign('2027-01-10', 'Ibadah Reguler I', 'WL 1', ids.tono!)
  })

  it('JD-11: jadwal yang belum terbit hanya terlihat superadmin', async () => {
    const entries = async (who: Who) => (await t.one<{ r: { entries: unknown[]; published_at: string | null } }>(who, "select public.roster_month('2027-01') as r")).r
    expect((await entries('superadmin')).entries).toHaveLength(3)
    expect(await entries('pembina')).toMatchObject({ entries: [], published_at: null })
    expect(await tasksOf('pembina')).toEqual([])
    await publish()
    expect((await entries('pembina')).entries).toHaveLength(3)
    expect((await entries('pembina')).published_at).not.toBeNull()
    expect((await tasksOf('pembina'))[0]!.tasks).toMatchObject([
      { name: 'WL 1', note: 'Memimpin pujian penyembahan' }, { name: 'Doper', note: 'Memimpin doa persiapan' },
    ])
  })

  it('JD-11: hanya superadmin yang menerbitkan, dan jadwal kosong atau yang sudah lewat ditolak', async () => {
    await expect(t.as('pembina', "select public.publish_roster('2027-01')")).rejects.toThrow('khusus_superadmin')
    await expect(t.as('pembina', "select public.roster_news('2027-01')")).rejects.toThrow('khusus_superadmin')
    await expect(publish('2027-02')).rejects.toThrow('jadwal_masih_kosong')
    await expect(publish('2026-11')).rejects.toThrow('jadwal_sudah_lewat')
  })

  it('NT-1: waktu terbit, yang dikabari hanya yang punya tugas dan menyalakan notifikasi', async () => {
    await register()
    expect(await news()).toEqual([{ name: 'Kiki Contoh', removed: false, reached: true }, { name: 'Tono Contoh', removed: false, reached: false }])
    await publish()
    expect(await send()).toMatchObject([{ kind: 'jadwal', data: { month: '2027-01', new: true, days: ['2027-01-03'] }, devices: [{ endpoint: DEVICE }] }])
    expect(await news()).toEqual([])
  })

  it('NT-1: setelah jadwal diubah, yang dikabari lagi hanya yang tugasnya berubah', async () => {
    await register()
    await register('superadmin', `${DEVICE}-2`)
    await publish()
    await send()
    await assign('2027-01-17', 'Ibadah Reguler I', 'WL 1', ids.sari!)
    expect(await news()).toEqual([{ name: 'Sari Contoh', removed: false, reached: true }])
    await clock('2026-12-28 11:00')
    await publish()
    expect((await send()).map((n) => [n.data, n.devices[0]!.endpoint])).toEqual([[{ month: '2027-01', new: false, days: ['2027-01-17'] }, `${DEVICE}-2`]])
    // Tugasnya dicabut semua: tetap dikabari, dengan daftar tanggal kosong.
    await assign('2027-01-17', 'Ibadah Reguler I', 'WL 1', null)
    expect(await news()).toEqual([{ name: 'Sari Contoh', removed: true, reached: true }])
    await clock('2026-12-28 12:00')
    await publish()
    expect((await send())[0]!.data).toEqual({ month: '2027-01', new: false, days: [] })
  })

  it('NT-2: H-1 pukul 18.00 berisi semua tugas besok, sekali saja', async () => {
    await register()
    await publish()
    await send()
    await clock('2027-01-02 17:59')
    await tick()
    expect(await send()).toEqual([])
    await clock('2027-01-02 18:00')
    await tick()
    await clock('2027-01-02 18:01')
    await tick()
    expect(await send()).toMatchObject([
      {
        kind: 'besok',
        data: {
          day: '2027-01-03',
          services: [
            { name: 'Ibadah Reguler I', time: '07:30', prayer: '07:00', tasks: [{ name: 'WL 1', note: 'Memimpin pujian penyembahan' }] },
            { name: 'Ibadah Reguler II', time: '09:30', prayer: '09:00', tasks: [{ name: 'Doper', note: 'Memimpin doa persiapan' }] },
          ],
        },
      },
    ])
  })

  it('NT-3: ibadah 09.30 diingatkan 08.55, 5 menit sebelum doa persiapan 09.00', async () => {
    await register()
    await publish()
    await send()
    const sent: string[] = []
    for (const time of ['06:54', '06:55', '06:56', '08:54', '08:55', '09:01', '09:30']) {
      await clock(`2027-01-03 ${time}`)
      await tick()
      for (const notice of await send()) sent.push(`${time} ${(notice.data as { service: { name: string } }).service.name}`)
    }
    expect(sent).toEqual(['06:55 Ibadah Reguler I', '08:55 Ibadah Reguler II'])
  })

  it('NT-4: yang izin, jadwal yang belum terbit, dan akun yang ditutup tidak diingatkan', async () => {
    const both = async () => {
      await clock('2027-01-02 18:30')
      await tick()
      await clock('2027-01-03 08:56')
      await tick()
      return (await send()).filter((n) => n.kind !== 'jadwal').length
    }
    await register()
    expect(await both()).toBe(0)
    await publish()
    await t.as('superadmin', "select public.save_roster_day('2027-01-03', null, null, null, $1)", [[ids.kiki]])
    expect(await both()).toBe(0)
    await t.as('superadmin', "select public.save_roster_day('2027-01-03', null, null, null, '{}')")
    await t.as('superadmin', 'select public.set_account_open($1, false)', [accounts.pembina.id])
    expect(await both()).toBe(0)
    await t.as('superadmin', 'select public.set_account_open($1, true)', [accounts.pembina.id])
    expect(await both()).toBe(1)
  })

  it('NT-5: setiap jenis bisa dimatikan sendiri', async () => {
    await register()
    await publish()
    await send()
    await t.as('pembina', 'select public.save_notice_choices(true, false, true, true)')
    await clock('2027-01-02 18:30')
    await tick()
    expect(await send()).toEqual([])
    expect((await t.one<{ r: Data }>('pembina', 'select public.push_settings($1) as r', [DEVICE])).r).toEqual({
      linked: true, on: true, silent: false, jadwal: true, besok: false, doa: true, laporan: true,
    })
  })

  it('NT-6: satu browser milik akun yang terakhir masuk, dan alamat di luar layanan push ditolak', async () => {
    await register()
    await register('superadmin')
    expect((await t.one<{ r: Data }>('pembina', 'select public.push_settings($1) as r', [DEVICE])).r.on).toBe(false)
    await t.as('pembina', 'select public.remove_push_device($1)', [DEVICE])
    expect((await t.one<{ r: Data }>('superadmin', 'select public.push_settings($1) as r', [DEVICE])).r.on).toBe(true)
    for (const endpoint of ['https://contoh.id/push', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.contoh.id/x'])
      await expect(register('pembina', endpoint)).rejects.toThrow()
  })

  it('NT-7: yang gagal dicoba lagi setelah 2 menit, dan HP yang mencabut izin dihapus', async () => {
    await register()
    await t.as('pembina', 'select public.send_sample_notice($1)', [DEVICE])
    const [first] = await take()
    expect(first).toMatchObject({ kind: 'coba' })
    expect(await take()).toEqual([])
    await clock('2026-12-28 10:02:01')
    expect((await take())[0]!.id).toBe(first!.id)
    await t.db.query('select public.finish_notices($1, $2)', [[first!.id], [first!.devices[0]!.id]])
    await clock('2026-12-28 10:04:30')
    expect(await take()).toEqual([])
    await expect(t.as('pembina', 'select public.send_sample_notice($1)', [DEVICE])).rejects.toThrow('notifikasi_belum_menyala')
  })

  it('tabel dan pengirimnya tertutup untuk akun aplikasi', async () => {
    for (const sql of ['select * from public.push_devices', 'select * from public.notices', 'select told from public.roster_publications', 'select public.take_notices()', "select public.finish_notices('{}', '{}')", 'select private.notice_tick()'])
      for (const who of ['pembina', 'superadmin', 'anon'] as const) await expect(t.as(who, sql)).rejects.toThrow('permission denied')
  })
})

it.runIf(__BRANCH__ === 'arcadia')('Arcadia tidak punya jadwal, jadi tidak punya notifikasi', async () => {
  t = await openDatabase('arcadia')
  await expect(t.as('superadmin', "select public.publish_roster('2027-01')")).rejects.toThrow('jadwal_tidak_tersedia')
  await expect(register()).rejects.toThrow('jadwal_tidak_tersedia')
  await expect(t.as('pembina', 'select public.push_settings($1)', [DEVICE])).rejects.toThrow('jadwal_tidak_tersedia')
})
