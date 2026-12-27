// Postgres kecil (PGlite) yang menjalankan file migrasi asli, dengan izin bawaan yang meniru Supabase.
// Dipakai tes dan server dev tanpa Docker. Dengan npm run test:postgres, tesnya memakai Postgres sungguhan.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import type { BranchId } from '../../src/config/branch.ts'
import accounts from './accounts.json' with { type: 'json' }
import { openPostgres } from './postgres.ts'

const SUPABASE_BASE = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

export async function openLocalDatabase(branch: BranchId) {
  const server = process.env.TES_POSTGRES
  const db = server ? await openPostgres(server) : new PGlite()
  // Di server Supabase, ketiga peran ini sudah ada.
  if (!server) await db.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls')
  await db.exec(SUPABASE_BASE)
  const folder = join(import.meta.dirname, '../migrations')
  for (const file of (await readdir(folder)).sort()) await db.exec(await readFile(join(folder, file), 'utf8'))
  for (const { id, email } of Object.values(accounts))
    await db.query(`insert into auth.users values ($1, $2, '{"provider": "google", "providers": ["google"]}')`, [id, email])
  await prepareBranch(db, branch)
  return db
}

/** Pengaturan cabang dan dua akun yang sudah aktif. Akunnya sendiri harus sudah ada di auth.users. */
export async function prepareBranch(db: Pick<PGlite, 'query'>, branch: BranchId) {
  await db.query('select private.setup_branch($1, $2, $3)', [branch, branch === 'arcadia' ? '2025-26' : null, accounts.superadmin.email])
  for (const role of ['pembina', 'superadmin'] as const) {
    const { id, name, nickname } = accounts[role]
    await db.query(
      `insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address, approved_at, welcomed_at)
       values ($1, $2, 'aktif', $3, $4, '1995-03-14', 'Jl. Contoh No. 1, Tangerang', now(), now())`,
      [id, role, name, nickname],
    )
  }
}

/** Menjalankan perintah seperti permintaan dari aplikasi. userId null berarti tanpa login. */
export const runAs = <T>(db: PGlite, userId: string | null, work: (tx: Transaction) => Promise<T>) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [userId ? JSON.stringify({ sub: userId }) : ''])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return work(tx)
  })
