import type { IncomingMessage, ServerResponse } from 'node:http'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'
import accounts from './accounts.json' with { type: 'json' }
import { chooseAccount } from './gateway.ts'
import { toRequest } from './vite-plugin.ts'

/** Alamat dan kunci Supabase di Docker laptop ini, dari npx supabase status. */
export interface DockerKeys {
  API_URL: string
  PUBLISHABLE_KEY: string
  SECRET_KEY: string
}

/**
 * Meneruskan permintaan aplikasi ke Supabase di Docker, jadi login, izin, dan fungsinya persis seperti prod.
 * Hanya halaman Google yang diganti halaman Akun contoh. Kunci rahasianya tetap di server dev ini.
 */
export function dockerDatabase({ API_URL, PUBLISHABLE_KEY, SECRET_KEY }: DockerKeys): Plugin {
  if (!['127.0.0.1', 'localhost'].includes(new URL(API_URL).hostname)) throw new Error('Hanya untuk Supabase di laptop ini.')
  const post = async (path: string, key: string, body: object) => {
    const response = await fetch(`${API_URL}/auth/v1/${path}`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!response.ok) throw new Error(`${path}: ${await response.text()}`)
    return (await response.json()) as Record<string, unknown>
  }
  async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/auth/v1/authorize') return chooseAccount(url.searchParams.get('redirect_to') ?? url.origin)
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      const { auth_code } = (await request.json()) as { auth_code: string }
      const account = Object.values(accounts).find((item) => item.id === auth_code)
      if (!account) return Response.json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { status: 400 })
      const { hashed_token } = await post('admin/generate_link', SECRET_KEY, { type: 'magiclink', email: account.email })
      return Response.json(await post('verify', PUBLISHABLE_KEY, { type: 'magiclink', token_hash: hashed_token }))
    }
    const headers = new Headers(request.headers)
    headers.delete('host')
    headers.delete('connection')
    headers.set('apikey', PUBLISHABLE_KEY)
    if (headers.get('authorization') === 'Bearer lokal') headers.set('authorization', `Bearer ${PUBLISHABLE_KEY}`)
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer()
    return fetch(API_URL + url.pathname + url.search, { method: request.method, headers, body })
  }
  const middleware = (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    if (!/^\/(auth|rest)\/v1\//.test(req.url ?? '')) return next()
    void (async () => {
      const response = await answer(await toRequest(req))
      const headers = Object.fromEntries([...response.headers].filter(([name]) => !['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(name)))
      const body = Buffer.from(await response.arrayBuffer())
      // Dimampatkan seperti di prod, supaya lama unduhnya sama.
      const zip = body.length > 1024 && String(req.headers['accept-encoding']).includes('gzip')
      res.writeHead(response.status, zip ? { ...headers, 'content-encoding': 'gzip' } : headers)
      res.end(zip ? gzipSync(body) : body)
    })().catch(next)
  }
  return {
    name: 'bkr-docker-database',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  }
}
