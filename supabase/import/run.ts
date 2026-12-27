// Memindahkan data aplikasi lama ke database baru. Cara pakainya ada di README, bagian "Importing the old data".
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { Client } from 'pg'
import { isBranchId } from '../../src/config/branch.ts'
import { openLocalDatabase } from '../local/database.ts'
import { convert } from './convert.ts'
import { compare, load, type Database } from './load.ts'
import { readExport, type OldData } from './read.ts'
import { writeReport } from './report.ts'

const { values: options } = parseArgs({
  options: {
    cabang: { type: 'string' },
    data: { type: 'string' },
    /** Memakai DATABASE_URL. Tanpa ini, latihan jalan di database sementara di memori. */
    database: { type: 'boolean', default: false },
    /** Tanpa ini, semua perubahan di DATABASE_URL dibatalkan di akhir. */
    simpan: { type: 'boolean', default: false },
    /** Email superadmin pertama. Hanya untuk database yang belum disiapkan. */
    superadmin: { type: 'string' },
  },
})

async function connect(): Promise<{ db: Database; close: () => Promise<void> }> {
  if (!options.database) {
    const db = await openLocalDatabase(old.branch)
    return { db: { query: async (sql, params) => db.query(sql, params) }, close: () => db.close() }
  }
  const url = new URL(process.env.DATABASE_URL ?? '')
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname)
  if (!local && (url.searchParams.get('sslmode') !== 'verify-full' || !url.searchParams.get('sslrootcert')))
    throw new Error('DATABASE_URL harus memakai sslmode=verify-full dan sslrootcert')
  const client = new Client({ connectionString: url.href })
  await client.connect()
  return { db: { query: async (sql, params) => client.query(sql, params as unknown[]) as never }, close: () => client.end() }
}

/** Ditanyakan setelah hasil pencocokan tampil, sebelum disimpan. */
async function confirm() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await terminal.question(`Periksa kolom "berbeda" di atas. Ketik "${old.branch}" untuk menyimpan ke ${new URL(process.env.DATABASE_URL!).hostname}: `)
  terminal.close()
  if (answer.trim() !== old.branch) throw new Error('Dibatalkan, tidak ada yang tersimpan')
}

async function prepare(db: Database, old: OldData) {
  const { rows } = await db.query<{ branch: string | null }>('select private.branch() as branch')
  if (rows[0]?.branch) return
  if (!options.superadmin) throw new Error('Database ini belum disiapkan. Tambahkan --superadmin <email Google superadmin pertama>.')
  await db.query('select private.setup_branch($1, $2, $3)', [old.branch, old.periods?.all[0] ?? null, options.superadmin])
}

if (!options.cabang || !isBranchId(options.cabang) || !options.data) throw new Error('Pakai --cabang arcadia atau --cabang mdl, dan --data <folder ekspor>')
if (options.simpan && !options.database) throw new Error('--simpan hanya dipakai bersama --database')

const old = await readExport(options.data, options.cabang)
const data = convert(old)
const { db, close } = await connect()
try {
  await db.query('begin')
  await prepare(db, old)
  await load(db, old, data)
  const checks = await compare(db, old)
  const report = join(options.data, `laporan-pindah-${old.branch}.xlsx`)
  await writeReport(report, old, checks, data.findings)
  console.table(Object.fromEntries(checks.map((check) => [check.label, { lama: check.old, baru: check.new, berbeda: check.different }])))
  console.table(Object.fromEntries(data.findings.map((finding) => [finding.title, { jumlah: finding.rows.length }])))
  console.log(`Laporan: ${report}`)
  if (options.simpan) await confirm()
  await db.query(options.simpan ? 'commit' : 'rollback')
  console.log(options.simpan ? 'Data tersimpan.' : options.database ? 'Latihan selesai, database dikembalikan seperti semula.' : 'Latihan selesai di database sementara.')
} finally {
  // Kalau gagal sebelum commit, Postgres membatalkan semuanya saat koneksi ditutup.
  await close()
}
