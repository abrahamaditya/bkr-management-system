// Pengganti PGlite dengan Postgres sungguhan, dengan versi yang sama seperti Supabase. Dinyalakan lewat npm run test:postgres.
import { randomBytes } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

const { types } = pg
/** Bentuk nilainya disamakan dengan PGlite: bigint menjadi angka, dan tanggal menjadi Date. */
const parsers: Record<number, (value: string) => unknown> = { 20: Number, 1082: (v) => new Date(v), 1114: (v) => new Date(v), 1184: (v) => new Date(v) }
const getTypeParser = ((id: number, format?: 'text') => parsers[id] ?? types.getTypeParser(id, format)) as typeof types.getTypeParser

/** Menyambung ke database yang sudah ada. Hanya punya bagian PGlite yang dipakai di sini. */
export function attachPostgres(url: string) {
  const connect = () => new pg.Pool({ connectionString: url, max: 4, types: { getTypeParser } })
  let pool = connect()
  const on = (client: Pick<pg.Pool, 'query'>) => ({
    query: (sql: string, params?: unknown[]) => client.query(sql, params),
    exec: (sql: string) => client.query(sql),
  })
  const db = {
    query: (sql: string, params?: unknown[]) => on(pool).query(sql, params),
    exec: (sql: string) => on(pool).exec(sql),
    async transaction(work: (tx: unknown) => Promise<unknown>) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        const result = await work(on(client as unknown as pg.Pool))
        await client.query('commit')
        return result
      } catch (error) {
        await client.query('rollback')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
    /** Postgres hanya bisa menyalin database yang sedang tidak dipakai. */
    async whileClosed<T>(work: () => Promise<T>) {
      await pool.end()
      const result = await work()
      pool = connect()
      return result
    },
  }
  return db as unknown as PGlite & Pick<typeof db, 'whileClosed'>
}

/** Database baru di server itu, dan dihapus saat ditutup. */
export async function openPostgres(server: string, template = 'template1'): Promise<PGlite> {
  const name = `tes_${randomBytes(6).toString('hex')}`
  const admin = async (sql: string) => {
    const client = new pg.Client({ connectionString: server })
    await client.connect()
    try {
      await client.query(sql)
    } finally {
      await client.end()
    }
  }
  await admin(`create database ${name} template ${template}`)
  const url = new URL(server)
  url.pathname = `/${name}`
  const db = attachPostgres(url.href)
  return Object.assign(db, {
    clone: () => db.whileClosed(() => openPostgres(server, name)),
    close: () => db.whileClosed(() => admin(`drop database ${name} with (force)`)),
  })
}
