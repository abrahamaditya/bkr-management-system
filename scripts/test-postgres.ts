// npm run test:postgres, atau npm run test:postgres -- --project mdl supabase/tests
// Menjalankan semua tes di Postgres sungguhan dengan versi yang sama seperti Supabase. Butuh Docker.
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import pg from 'pg'

const IMAGE = 'public.ecr.aws/supabase/postgres:17.12.0.012'
const NAME = 'absensi-bkr-tes'
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim()

// Isinya data karangan dan ikut terhapus, jadi penyimpanan yang aman tidak diperlukan dan tesnya lebih cepat.
// Sisa tes sebelumnya yang dihentikan di tengah jalan.
spawnSync('docker', ['rm', '-f', NAME], { stdio: 'ignore' })
docker('run', '-d', '--rm', '--name', NAME, '-p', '127.0.0.1:0:5432', '-e', 'POSTGRES_PASSWORD=postgres', IMAGE,
  'postgres', '-c', 'config_file=/etc/postgresql/postgresql.conf', '-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off')
let status = 1
try {
  const server = `postgres://postgres:postgres@${docker('port', NAME, '5432').split('\n')[0]}/postgres`
  for (let left = 60; ; left--) {
    const client = new pg.Client({ connectionString: server })
    try {
      await client.connect()
      await client.query('select 1')
      await client.end()
      break
    } catch (error) {
      if (left === 0) throw error
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
  const vitest = join(import.meta.dirname, '../node_modules/vitest/vitest.mjs')
  status = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, TES_POSTGRES: server } }).status ?? 1
} finally {
  docker('stop', '-t', '1', NAME)
}
process.exit(status)
