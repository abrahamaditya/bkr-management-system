// npm run docker:beban: meniru 20 HP yang mengabsen bersamaan di satu ibadah, dengan sinyal yang kadang putus.
// Jalankan npm run docker:mdl atau docker:arcadia dengan --besar lebih dulu. Yang dituju hanya Supabase di laptop ini,
// dan daftar hadir ibadah yang sedang dibuka di sana dikosongkan dulu.
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import accounts from '../supabase/local/accounts.json' with { type: 'json' }
import { attachPostgres } from '../supabase/local/postgres.ts'

const PHONES = Number(process.argv[2] ?? 20)
const KIDS_PER_PHONE = 20
/** Anak yang diabsen dua HP pada saat yang sama. */
const SHARED = 4
const keys = JSON.parse(execFileSync('npx supabase status -o json', { cwd: join(import.meta.dirname, '..'), shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as Record<'API_URL' | 'DB_URL' | 'PUBLISHABLE_KEY' | 'SECRET_KEY', string>
if (new URL(keys.API_URL).hostname !== '127.0.0.1') throw new Error('Hanya untuk Supabase di laptop ini.')

const post = async (path: string, key: string, body: object, signal?: AbortSignal) => {
  const response = await fetch(keys.API_URL + path, {
    method: 'POST', signal, body: JSON.stringify(body),
    headers: { apikey: keys.PUBLISHABLE_KEY, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  })
  if (!response.ok) throw new Error(`${path} ${response.status}: ${await response.text()}`)
  return response.json()
}
async function signIn(email: string): Promise<string> {
  const link = await fetch(`${keys.API_URL}/auth/v1/admin/generate_link`, {
    method: 'POST', body: JSON.stringify({ type: 'magiclink', email }),
    headers: { apikey: keys.SECRET_KEY, authorization: `Bearer ${keys.SECRET_KEY}`, 'content-type': 'application/json' },
  }).then((response) => response.json())
  return (await post('/auth/v1/verify', keys.PUBLISHABLE_KEY, { type: 'magiclink', token_hash: link.hashed_token })).access_token
}
const tokens = [await signIn(accounts.pembina.email), await signIn(accounts.superadmin.email)]

const db = attachPostgres(keys.DB_URL)
const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]!
const { service, branch } = await one<{ service: string; branch: string }>(`
  select s.id as service, (select branch from public.app_settings) as branch from public.services s
  where private.is_open(s.service_date, s.start_time, private.clock()) order by s.start_time desc, s.name desc limit 1`)
await db.query('delete from public.attendance where service_id = $1', [service])
const pointsNow = () => one<{ sum: number }>('select coalesce(sum(total), 0)::int as sum from public.kid_points')
const before = await pointsNow()
const kids = (await db.query<{ id: string }>('select id from public.kids order by md5(id) limit $1', [PHONES * KIDS_PER_PHONE])).rows.map((kid) => kid.id)
if (kids.length < PHONES * 6) throw new Error('Anaknya terlalu sedikit. Isi datanya dengan --besar.')

const times: Record<string, number[]> = {}
const problems: string[] = []
const timed = async <T>(name: string, work: () => Promise<T>) => {
  const start = performance.now()
  const result = await work()
  ;(times[name] ??= []).push(performance.now() - start)
  return result
}
const expected = new Set<string>()
const cancelled = new Set<string>()
let lost = 0

async function phone(n: number) {
  const token = tokens[n % tokens.length]!
  const call = (name: string, body: object, signal?: AbortSignal) => post(`/rest/v1/rpc/${name}`, token, body, signal)
  const share = Math.floor(kids.length / PHONES)
  const own = kids.slice(n * share, (n + 1) * share)
  const neighbour = ((n + 1) % PHONES) * share
  const queue = [...kids.slice(neighbour, neighbour + SHARED), ...own]
  let busy = true
  const seen: Record<string, string | null> = {}
  const list = async (name: string, key: string) => {
    const answer = await timed(`daftar ${name}`, () => call('changed_list', { p_list: name, p_key: key, p_seen: seen[name] ?? null }))
    seen[name] = answer.version
  }
  const failed = (error: unknown) => void problems.push(String(error).slice(0, 160))
  const poll = async (name: string, key: string, every: number) => {
    await wait(Math.random() * every)
    while (busy) {
      await list(name, key).catch(failed)
      await wait(every)
    }
  }
  const polling = [poll('attendance', service, 5000), poll('kids', branch === 'arcadia' ? '2026-27' : '2026', 20_000)]
  for (const [i, kid] of queue.entries()) {
    await wait(200 + Math.random() * 800)
    const at = Date.now()
    const record = (signal?: AbortSignal) => call('record_attendance', { p_service_id: service, p_kid_id: kid, p_method: 'Manual', p_seconds_ago: Math.round((Date.now() - at) / 1000) }, signal)
    try {
      if (i % 6 === 3) {
        // Sinyal putus setelah permintaannya berangkat: jawabannya hilang, lalu dikirim lagi.
        lost++
        await record(AbortSignal.timeout(Math.round(2 + Math.random() * 10))).catch(() => {})
        await wait(700)
      }
      const answer = await timed('catat absen', () => record())
      if (!['recorded', 'already'].includes(answer.result)) problems.push(`jawaban ${answer.result}`)
      expected.add(kid)
      if (i >= SHARED * 2 && i % 9 === 0) {
        await timed('batalkan absen', () => call('cancel_attendance', { p_service_id: service, p_kid_id: kid }))
        cancelled.add(kid)
      }
    } catch (error) {
      failed(error)
    }
  }
  busy = false
  await Promise.all(polling)
}
const started = performance.now()
await Promise.all(Array.from({ length: PHONES }, (_, n) => phone(n)))

const found = new Set((await db.query<{ kid_id: string }>('select kid_id from public.attendance where service_id = $1', [service])).rows.map((row) => row.kid_id))
const wanted = new Set([...expected].filter((kid) => !cancelled.has(kid)))
const missing = [...wanted].filter((kid) => !found.has(kid)).length
const extra = [...found].filter((kid) => !wanted.has(kid)).length
console.log(`${PHONES} HP, ${expected.size} anak diabsen, ${cancelled.size} dibatalkan, ${lost} jawaban dihilangkan, ${Math.round((performance.now() - started) / 1000)} detik`)
for (const [name, list] of Object.entries(times)) {
  list.sort((a, b) => a - b)
  const at = (part: number) => `${Math.round(list[Math.min(list.length - 1, Math.floor(list.length * part))]!)} ms`
  console.log(`  ${name.padEnd(18)} ${String(list.length).padStart(5)} kali, tengah ${at(0.5)}, 95% di bawah ${at(0.95)}, terlama ${at(1)}`)
}
let sound = missing === 0 && extra === 0 && problems.length === 0
console.log(`  hilang ${missing}, berlebih ${extra}, galat ${problems.length}`, [...new Set(problems)].slice(0, 5))
if (branch === 'arcadia') {
  const gained = (await pointsNow()).sum - before.sum
  sound &&= gained === found.size * 10
  console.log(`  poin bertambah ${gained}, seharusnya ${found.size * 10}`)
}
await db.close()
if (!sound) process.exitCode = 1
