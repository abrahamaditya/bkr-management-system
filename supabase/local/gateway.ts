// Meniru bagian API Supabase yang dipakai aplikasi: login, tabel, dan fungsi. Hanya untuk tes dan server dev.
import type { PGlite } from '@electric-sql/pglite'
import accounts from './accounts.json' with { type: 'json' }
import { runAs } from './database.ts'

export interface LocalAccount {
  id: string
  email: string
  name: string
}
const USERS: LocalAccount[] = Object.values(accounts)

class Rejection extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const ident = (value: string) => {
  if (!/^[a-z][a-z0-9_]*$/.test(value)) throw new Rejection(400, 'PGRST100', `Nama "${value}" tidak didukung`)
  return `"${value}"`
}
const STATUS: Record<string, number> = { '42501': 403, '23505': 409, '23503': 409 }
const CONTROL = new Set(['select', 'order', 'columns', 'limit', 'offset'])

/** Isi sesi seperti yang dikirim Supabase setelah masuk dengan Google. */
export function sessionOf(user: LocalAccount) {
  const expires = Math.floor(Date.now() / 1000) + 3600
  return {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: expires, role: 'authenticated' })}.bG9rYWw`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expires,
    refresh_token: user.id,
    user: {
      id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, created_at: '2026-01-01T00:00:00Z',
      app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: user.name },
    },
  }
}

const SAMPLE_LABELS: Record<keyof typeof accounts, string> = {
  pembina: 'Kakak Pembina',
  superadmin: 'Super Admin',
  baru: 'Akun baru yang belum pernah masuk',
  menunggu: 'Akun yang menunggu disetujui',
}

/** Pengganti halaman Google di server dev. Tidak ada kata sandi, cukup pilih akunnya. */
export function chooseAccount(redirectTo: string) {
  const back = (params: Record<string, string>) => {
    const url = new URL(redirectTo)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    return url.href.replaceAll('&', '&amp;')
  }
  const choices = (Object.keys(accounts) as (keyof typeof accounts)[])
    .map((key) => `<a href="${back({ code: accounts[key].id })}"><b>${SAMPLE_LABELS[key]}</b><br>${accounts[key].name}</a>`)
    .join('')
  const cancel = back({ error: 'access_denied', error_code: 'access_denied', error_description: 'The user denied access' })
  return new Response(
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Akun contoh</title>
    <style>body{font:18px/1.4 system-ui;max-width:26rem;margin:3rem auto;padding:0 1rem}a{display:block;padding:1rem;margin:.75rem 0;border:2px solid #ccd;border-radius:1rem;color:inherit;text-decoration:none}</style>
    <h1>Akun contoh</h1><p>Halaman ini menggantikan Google di server percobaan. Pilih akun untuk masuk.</p>${choices}<a href="${cancel}">Batal</a></html>`,
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
  )
}

export function createGateway(db: PGlite) {
  async function auth(request: Request, url: URL) {
    if (url.pathname.endsWith('/logout')) return json(204)
    if (url.pathname.endsWith('/authorize')) return chooseAccount(url.searchParams.get('redirect_to') ?? url.origin)
    if (!url.pathname.endsWith('/token')) throw new Rejection(404, 'not_found', 'Tidak didukung')
    const body = (await request.json()) as { auth_code?: string; code_verifier?: string; refresh_token?: string }
    const id = url.searchParams.get('grant_type') === 'refresh_token' ? body.refresh_token : body.code_verifier && body.auth_code
    const user = USERS.find((item) => item.id === id)
    return user ? json(200, sessionOf(user)) : json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
  }

  async function rest(request: Request, url: URL) {
    const token = request.headers.get('authorization')?.split('.')[1]
    const userId = token ? (JSON.parse(atob(token.replaceAll('-', '+').replaceAll('_', '/'))) as { sub: string }).sub : null
    const [target = '', routine] = url.pathname.replace('/rest/v1/', '').split('/')
    const body: unknown = request.method === 'GET' || request.method === 'DELETE' ? null : await request.json()
    const params: unknown[] = []
    const bind = (value: unknown) => `$${params.push(value)}`

    if (target === 'rpc') {
      const args = Object.entries(body as object).map(([key, value]) => `${ident(key)} => ${bind(value)}`)
      const sql = `select to_json(public.${ident(routine ?? '')}(${args.join(', ')})) as body`
      return json(200, await runAs(db, userId, async (tx) => (await tx.query<{ body: unknown }>(sql, params)).rows[0]!.body))
    }

    const table = `public.${ident(target)}`
    const columns = (url.searchParams.get('select') ?? '*').split(',').map((c) => (c === '*' ? c : `${table}.${ident(c)}`)).join(', ')
    const record = () => `json_populate_record(null::${table}, ${bind(JSON.stringify(body))})`
    const keys = Object.keys((body as object | null) ?? {}).map(ident)
    let sql: string
    if (request.method === 'POST') sql = `insert into ${table} (${keys.join(', ')}) select ${keys.join(', ')} from ${record()}`
    else if (request.method === 'PATCH') sql = `update ${table} set ${keys.map((k) => `${k} = body.${k}`).join(', ')} from (select * from ${record()}) body`
    else if (request.method === 'DELETE') sql = `delete from ${table}`
    else sql = `select ${columns} from ${table}`

    const filters = [...url.searchParams].filter(([key]) => !CONTROL.has(key))
    if (filters.length > 0)
      sql += ` where ${filters
        .map(([key, value]) => {
          if (!value.startsWith('eq.')) throw new Rejection(400, 'PGRST100', `Filter "${value}" tidak didukung`)
          return `${table}.${ident(key)} = ${bind(value.slice(3))}`
        })
        .join(' and ')}`
    if (request.method !== 'GET') sql += ` returning ${columns}`

    const single = request.headers.get('accept')?.includes('vnd.pgrst.object')
    const rows = await runAs(db, userId, async (tx) => {
      const found = (await tx.query<{ body: unknown[] }>(`with t as (${sql}) select coalesce(json_agg(t), '[]'::json) as body from t`, params)).rows[0]!.body
      if (single && found.length !== 1) throw new Rejection(406, 'PGRST116', 'Cannot coerce the result to a single JSON object')
      return found
    })
    if (request.method !== 'GET' && !request.headers.get('prefer')?.includes('return=representation')) return json(204)
    return json(request.method === 'POST' ? 201 : 200, single ? rows[0] : rows)
  }

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    try {
      return url.pathname.startsWith('/auth/v1/') ? await auth(request, url) : await rest(request, url)
    } catch (error) {
      if (error instanceof Rejection) return json(error.status, { code: error.code, message: error.message, details: null, hint: null })
      const { code, message, detail } = error as { code?: string; message: string; detail?: string }
      return json(STATUS[code ?? ''] ?? 400, { code: code ?? '', message, details: detail ?? null, hint: null })
    }
  }
}
