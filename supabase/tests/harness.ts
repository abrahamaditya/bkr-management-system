import type { Results } from '@electric-sql/pglite'
import accounts from '../local/accounts.json' with { type: 'json' }
import { openLocalDatabase, runAs } from '../local/database'

/** stranger punya akun Google, tetapi belum pernah mengisi data diri. */
const USERS = { pembina: accounts.pembina.id, superadmin: accounts.superadmin.id, stranger: accounts.baru.id, anon: null } as const
export type Who = keyof typeof USERS

export async function openDatabase(branch: 'arcadia' | 'mdl') {
  const db = await openLocalDatabase(branch)

  /** Menjalankan satu perintah seperti permintaan dari aplikasi, dengan peran tertentu. */
  const as = <T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<Results<T>> =>
    runAs(db, USERS[who], (tx) => tx.query<T>(sql, params))
  const one = async <T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []) =>
    (await as<T>(who, sql, params)).rows[0]!

  /** Kegiatan yang mulai sekian menit dari sekarang, menurut jam Jakarta. */
  async function addService(name: string, startsInMinutes = 0) {
    const row = await one<{ id: string }>(
      'pembina',
      `insert into public.services (name, service_date, start_time)
       select $1, t::date, date_trunc('minute', t)::time
       from (select (now() + make_interval(mins => $2)) at time zone 'Asia/Jakarta' as t) s returning id`,
      [name, startsInMinutes],
    )
    return row.id
  }
  const addKid = async (name: string) =>
    (await one<{ id: string }>('pembina', 'insert into public.kids (name) values ($1) returning id', [name])).id
  const record = async (serviceId: string, kidId: string, method = 'Manual', secondsAgo = 0, who: Who = 'pembina', late = false) =>
    (
      await one<{ r: { result: string; attended_at?: string } }>(
        who,
        'select public.record_attendance($1, $2, $3, $4, $5) as r',
        [serviceId, kidId, method, secondsAgo, late],
      )
    ).r
  const points = async (kidId: string, period = '2025-26') =>
    (
      await db.query<Record<string, number | string | null>>(
        'select kehadiran, menara_doa, hafalan, jiwa_baru, aktivitas, gemar, total from public.kid_points where kid_id = $1 and period = $2',
        [kidId, period],
      )
    ).rows[0] ?? null

  return { db, as, one, addService, addKid, record, points }
}

export type TestDatabase = Awaited<ReturnType<typeof openDatabase>>
