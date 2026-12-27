// Mengukur semua fungsi baca dengan data karangan yang besar, di Postgres sungguhan.
// DATABASE_URL=postgres://... node scripts/measure-database.ts mdl 4
// Database-nya harus kosong dan khusus untuk pengukuran, karena diisi data karangan.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import pg from 'pg'
import type { BranchId } from '../src/config/branch.ts'
import accounts from '../supabase/local/accounts.json' with { type: 'json' }
import { seedLarge } from '../supabase/local/large.ts'

const branch = process.argv[2] as BranchId
const years = Number(process.argv[3] ?? 1)
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
const { rows: found } = await db.query(`select to_regclass('public.kids') as kids`)
if (!found[0].kids) {
  const folder = join(import.meta.dirname, '../supabase/migrations')
  for (const file of (await readdir(folder)).sort()) await db.query(await readFile(join(folder, file), 'utf8'))
  await db.query('select private.setup_branch($1, $2, $3)', [branch, branch === 'arcadia' ? '2026-27' : null, accounts.superadmin.email])
  await db.query('insert into auth.users (id, email) values ($1, $2)', [accounts.superadmin.id, accounts.superadmin.email])
  await db.query(
    `insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address) values ($1, 'superadmin', 'aktif', $2, 'Uji', '1995-01-01', 'Uji')
     on conflict (user_id) do update set role = 'superadmin', status = 'aktif'`,
    [accounts.superadmin.id, accounts.superadmin.name],
  )
  await db.query(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '2026-12-27 09:20+07' $$`)
  await db.query(`insert into public.services (name, service_date, start_time) values ('Ibadah Contoh', '2026-12-27', '09:30')`)
  await seedLarge((sql, params) => db.query(sql, params), branch, years)
}
const { rows: size } = await db.query(`select (select count(*) from public.kids) anak, (select count(*) from public.services) kegiatan, (select count(*) from public.attendance) absen, pg_size_pretty(pg_database_size(current_database())) ukuran`)
console.log(branch, JSON.stringify(size[0]))
const scope = branch === 'arcadia' ? '2026-27' : '2026'
const { rows: pick } = await db.query(`select (select id from public.services where service_date = '2026-12-20' order by start_time offset 1 limit 1) service, (select kid_id from public.attendance group by 1 order by count(*) desc limit 1) kid`)
const { service, kid } = pick[0]

const calls: [string, unknown[]][] = [
  ['app_context', []], ['today_overview', []], ['kid_list', [scope]], ['service_list', [scope]], ['kid_detail', [kid, scope]],
  ['service_attendance', [service]], ['attended_elsewhere', [service]], ['attendance_report', [scope]], ['kid_days_report', [scope]],
  ...(branch === 'mdl'
    ? ([['follow_up', [scope]], ['card_overview', []], ['kid_card', [kid]], ['roster_month', ['2026-12']], ['my_roster', []], ['flock_overview', []], ['shepherd_list', []], ['shepherd_history', [null]], ['shepherd_history', [kid]], ['card_payment_list', []]] as [string, unknown[]][])
    : ([['points_report', [scope]], ['period_summary', [scope]]] as [string, unknown[]][])),
]
/** Seperti permintaan dari aplikasi: satu transaksi dengan peran authenticated. */
async function ask(name: string, args: unknown[]) {
  await db.query('begin')
  await db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [accounts.superadmin.id, JSON.stringify({ sub: accounts.superadmin.id, role: 'authenticated' })])
  await db.query('set local role authenticated')
  const start = performance.now()
  const { rows } = await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(', ')})::text as body`, args)
  const took = performance.now() - start
  await db.query('commit')
  return { took, body: (rows[0].body ?? 'null') as string }
}
console.log('fungsi'.padEnd(22), 'tengah ms'.padStart(10), 'terlama ms'.padStart(11), 'KB'.padStart(8), 'KB gzip'.padStart(8))
for (const [name, args] of calls) {
  const runs = []
  for (let i = 0; i < 7; i++) runs.push(await ask(name, args))
  const times = runs.map((run) => run.took).sort((a, b) => a - b)
  const { body } = runs[0]!
  console.log(name.padEnd(22), times[3]!.toFixed(0).padStart(10), times[6]!.toFixed(0).padStart(11), (body.length / 1024).toFixed(0).padStart(8), (gzipSync(body).length / 1024).toFixed(0).padStart(8))
}
await db.end()
