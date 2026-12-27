// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const PERIOD = '2025-26'
interface Entry {
  role: string | null
  category: string
  change: number | null
  reason: string | null
  service: string | null
  before: string | null
  after: string | null
}
interface Summary {
  next: string
  services: number
  attendance: number
  kids: number
  points: number
  open: { name: string }[]
  moving: { name: string }[]
}

describe.runIf(__BRANCH__ === 'arcadia')('Catatan dan tutup periode', () => {
  let t: TestDatabase
  const call = async <T,>(sql: string, params: unknown[] = [], who: Who = 'pembina') => (await t.one<{ r: T }>(who, `select ${sql} as r`, params)).r
  const adjust = (kid: string, category: string, delta: number, who: Who = 'pembina') =>
    call('public.adjust_points($1, $2, $3, $4)', [kid, PERIOD, category, delta], who)
  const history = async (kid: string, who: Who = 'pembina') =>
    (await call<Entry[]>('public.point_history($1, $2)', [kid, PERIOD], who)).map((e) => [e.role, e.category, e.change, e.reason, e.service])

  describe('PO-10 catatan perubahan poin', () => {
    beforeAll(async () => { t = await openDatabase('arcadia') }, 60_000)

    it('menyebut peran, sebab, dan perubahan yang benar-benar terjadi', async () => {
      const kid = await t.addKid('Anak Catatan')
      await adjust(kid, 'hafalan', 10)
      await adjust(kid, 'hafalan', -10, 'superadmin')
      await adjust(kid, 'hafalan', -10)
      expect(await history(kid)).toEqual([
        ['superadmin', 'hafalan', -10, 'manual', null],
        ['pembina', 'hafalan', 10, 'manual', null],
      ])
    })
    it('mencatat batal absen, ganti nama, dan hapus kegiatan, tetapi tidak mengulang absen biasa', async () => {
      const kid = await t.addKid('Anak Kegiatan')
      const [first, second] = [await t.addService('Ibadah Catatan'), await t.addService('Ibadah Dihapus Nanti')]
      await t.record(first, kid)
      await t.record(second, kid)
      expect(await history(kid)).toEqual([])
      await t.as('pembina', `update public.services set name = 'Menara Doa Catatan' where id = $1`, [first])
      await t.as('pembina', 'select public.cancel_attendance($1, $2)', [first, kid])
      await t.as('superadmin', 'delete from public.services where id = $1', [second])
      expect(await history(kid)).toEqual([
        ['superadmin', 'kehadiran', -10, 'hapus_kegiatan', 'Ibadah Dihapus Nanti'],
        ['pembina', 'menara_doa', -10, 'batal_absen', 'Menara Doa Catatan'],
        ['pembina', 'menara_doa', 10, 'nama_kegiatan', 'Menara Doa Catatan'],
        ['pembina', 'kehadiran', -10, 'nama_kegiatan', 'Menara Doa Catatan'],
      ])
    })
    it('GEMAR dicatat dengan nilai sebelum dan sesudahnya, hanya kalau berubah', async () => {
      const kid = await t.addKid('Anak Gemar')
      for (const value of ['Rajin', 'Rajin', null]) await call('public.set_gemar($1, $2, $3)', [kid, PERIOD, value])
      const log = await call<Entry[]>('public.point_history($1, $2)', [kid, PERIOD])
      expect(log.map((e) => [e.category, e.before, e.after])).toEqual([['gemar', 'Rajin', null], ['gemar', null, 'Rajin']])
    })
    it('hanya petugas yang bisa membaca, per periode', async () => {
      const kid = await t.addKid('Anak Rahasia')
      await adjust(kid, 'aktivitas', 10)
      expect(await history(kid, 'superadmin')).toHaveLength(1)
      expect(await call('public.point_history($1, $2)', [kid, '2024-25'])).toEqual([])
      await expect(history(kid, 'stranger')).rejects.toThrow('tidak_punya_akses')
      await expect(history(kid, 'anon')).rejects.toThrow(/permission denied/)
    })
    it('anak yang sudah dihapus dijawab dengan jelas', async () => {
      await expect(adjust('ZZZZ-0000', 'hafalan', 10)).rejects.toThrow('anak_tidak_ditemukan')
      await expect(call('public.set_gemar($1, $2, $3)', ['ZZZZ-0000', PERIOD, 'Rajin'])).rejects.toThrow('anak_tidak_ditemukan')
    })
    it('X-7 perubahan yang dikirim bersamaan semuanya terhitung', async () => {
      const kid = await t.addKid('Anak Bersamaan')
      await Promise.all(Array.from({ length: 12 }, (_, i) => adjust(kid, 'hafalan', 10, i % 2 ? 'pembina' : 'superadmin')))
      expect(await t.points(kid)).toMatchObject({ hafalan: 120, total: 120 })
      expect(await history(kid)).toHaveLength(12)
    })
  })

  describe('Tutup periode', () => {
    beforeEach(async () => { t = await openDatabase('arcadia') }, 60_000)
    const summary = (who: Who = 'superadmin', period = PERIOD) => call<Summary>('public.period_summary($1)', [period], who)
    const close = () => call<string>('public.close_period($1)', [PERIOD], 'superadmin')
    const periodOf = async (id: string) => (await t.db.query<{ period: string }>('select period from public.services where id = $1', [id])).rows[0]!.period

    it('AK-6 ringkasannya khusus superadmin dan hanya untuk periode aktif', async () => {
      await expect(summary('pembina')).rejects.toThrow('khusus_superadmin')
      await expect(summary('superadmin', '2024-25')).rejects.toThrow('periode_sudah_ditutup')
    })
    it('PR-8 ditolak selama masih ada absen yang dibuka, tanpa mengubah apa pun', async () => {
      const kid = await t.addKid('Anak Buka')
      const id = await t.addService('Ibadah Berjalan')
      await t.record(id, kid)
      expect((await summary()).open.map((s) => s.name)).toEqual(['Ibadah Berjalan'])
      await expect(close()).rejects.toThrow('absen_masih_dibuka')
      expect((await t.db.query('select name, is_active from public.periods')).rows).toEqual([{ name: PERIOD, is_active: true }])
      await adjust(kid, 'hafalan', 10)
    })
    it('PR-9 kegiatan yang belum mulai pindah ke periode baru, yang sudah lewat tetap', async () => {
      const kid = await t.addKid('Anak Pindah')
      const past = await t.addService('Ibadah Lewat', -110)
      await t.record(past, kid, 'Manual', 30 * 60)
      await adjust(kid, 'hafalan', 10)
      const soon = await t.addService('Ibadah Nanti', 60)
      const later = await t.addService('Ibadah Minggu Depan', 7 * 24 * 60)

      expect(await summary()).toMatchObject({
        next: '2026-27', services: 1, attendance: 1, kids: 1, points: 20, open: [],
        moving: [{ name: 'Ibadah Nanti' }, { name: 'Ibadah Minggu Depan' }],
      })
      expect(await close()).toBe('2026-27')
      expect([await periodOf(past), await periodOf(soon), await periodOf(later)]).toEqual([PERIOD, '2026-27', '2026-27'])

      // Kegiatan yang pindah bisa dipakai seperti biasa, dan poinnya masuk ke periode baru.
      await t.as('pembina', `update public.services set start_time = ((now() at time zone 'Asia/Jakarta')::time(0)), service_date = (now() at time zone 'Asia/Jakarta')::date where id = $1`, [soon])
      expect((await t.record(soon, kid)).result).toBe('recorded')
      expect(await t.points(kid, '2026-27')).toMatchObject({ kehadiran: 10, total: 10 })
      expect(await t.points(kid, PERIOD)).toMatchObject({ total: 20 })
    })
    it('petugas tidak bisa memindahkan kegiatan ke periode lain sendiri', async () => {
      const id = await t.addService('Ibadah Tetap', 60)
      for (const who of ['pembina', 'superadmin'] as const)
        await expect(t.as(who, `update public.services set period = '2026-27' where id = $1`, [id])).rejects.toThrow(/permission denied/)
    })
  })
})
