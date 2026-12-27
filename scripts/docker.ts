// npm run docker:mdl atau docker:arcadia: server dev yang memakai Supabase di Docker, diisi ulang dengan data contoh.
// Tambahan setelah --: --besar menambah data seukuran cabang aslinya, --isi-saja tidak menyalakan server dev.
import { execFileSync, spawn } from 'node:child_process'
import { join } from 'node:path'
import { isBranchId } from '../src/config/branch.ts'
import accounts from '../supabase/local/accounts.json' with { type: 'json' }
import { prepareBranch } from '../supabase/local/database.ts'
import type { DockerKeys } from '../supabase/local/docker-plugin.ts'
import { seedLarge } from '../supabase/local/large.ts'
import { attachPostgres } from '../supabase/local/postgres.ts'
import { seedSampleData, seedSecondServices, seedUpcoming } from '../supabase/local/seed.ts'

const [branch, ...options] = process.argv.slice(2)
if (!isBranchId(branch)) throw new Error('Tulis cabangnya: mdl atau arcadia.')
const root = join(import.meta.dirname, '..')
// Login Google diganti halaman Akun contoh, jadi kuncinya boleh kosong.
const env = { GOOGLE_CLIENT_ID: 'lokal', GOOGLE_CLIENT_SECRET: 'lokal', ...process.env }
const supabase = (args: string, quiet = false) =>
  execFileSync(`npx supabase ${args}`, { cwd: root, env, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', quiet ? 'ignore' : 'inherit'] })

console.log('Menyalakan Supabase di Docker...')
supabase('start -x edge-runtime,storage-api,realtime,logflare,vector,imgproxy')
const keys = JSON.parse(supabase('status -o json', true)) as DockerKeys & { DB_URL: string }
console.log('Mengisi ulang database...')
supabase('db reset --local --no-seed')

for (const { id, email, name } of Object.values(accounts)) {
  const response = await fetch(`${keys.API_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: keys.SECRET_KEY, authorization: `Bearer ${keys.SECRET_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ id, email, email_confirm: true, user_metadata: { full_name: name } }),
  })
  if (!response.ok) throw new Error(`Akun contoh gagal dibuat: ${await response.text()}`)
}
const db = attachPostgres(keys.DB_URL)
await db.exec(`update auth.users set raw_app_meta_data = '{"provider": "google", "providers": ["google"]}'`)
await prepareBranch(db, branch)
await seedSampleData(db, branch)
if (branch === 'mdl') {
  await seedSecondServices(db)
  await seedUpcoming(db)
}
if (options.includes('--besar')) await db.transaction((tx) => seedLarge((sql, params) => tx.query(sql, params), branch))
await db.close()
console.log('Database siap.')

if (!options.includes('--isi-saja'))
  spawn(`npm run dev:${branch}`, { cwd: root, shell: true, stdio: 'inherit', env: { ...env, SUPABASE_LOKAL: JSON.stringify(keys) } })
