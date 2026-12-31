import type { IncomingMessage } from 'node:http'
import type { Plugin } from 'vite'
import { BRANCHES, type BranchId } from '../../src/config/branch.ts'
import { deliver } from '../functions/_shared/deliver.ts'
import { createVapidKeys, type VapidKeys } from '../functions/_shared/webpush.ts'

export async function toRequest(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const headers = Object.entries(req.headers).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value] as [string, string]] : []))
  return new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined })
}

/**
 * Database di dalam server dev. Isinya kembali seperti semula setiap server dinyalakan ulang.
 * realData: folder ekspor aplikasi lama. Anak, kegiatan, absen, dan poinnya menggantikan data contoh.
 */
export function localDatabase(branch: BranchId, realData?: string): Plugin {
  const hasNotices = BRANCHES[branch].features.serviceSchedule
  let keys: VapidKeys
  return {
    name: 'bkr-local-database',
    apply: 'serve',
    async config() {
      if (!hasNotices) return
      // Baru setiap server dinyalakan, sama seperti databasenya.
      keys = await createVapidKeys()
      return { define: { 'import.meta.env.VITE_VAPID_PUBLIC_KEY': JSON.stringify(keys.publicKey) } }
    },
    configureServer(server) {
      const gateway = (async () => {
        const [{ openLocalDatabase }, { createGateway }, { seedAroundExport, seedReports, seedSampleData, seedSecondServices, seedUpcoming }] = await Promise.all([
          import('./database.ts'),
          import('./gateway.ts'),
          import('./seed.ts'),
        ])
        const db = await openLocalDatabase(branch)
        if (realData) {
          const [{ readExport }, { convert }, { load }] = await Promise.all([
            import('../import/read.ts'),
            import('../import/convert.ts'),
            import('../import/load.ts'),
          ])
          const old = await readExport(realData, branch)
          await load({ query: async (sql, params) => db.query(sql, params) }, old, convert(old))
          await seedAroundExport(db, branch, old.localAccounts)
        } else {
          await seedSampleData(db, branch)
          if (branch === 'mdl') {
            await seedSecondServices(db)
            await seedUpcoming(db)
            await seedReports(db)
          }
        }
        if (hasNotices) {
          // Pengganti pg_cron dan Edge Function: notifikasinya benar-benar dikirim ke browser yang menyalakannya.
          let busy = false
          const timer = setInterval(() => {
            if (busy) return
            busy = true
            void (async () => {
              await db.query('select private.notice_tick()')
              const { rows } = await db.query<{ now: string }>('select private.clock() as now')
              const { sent, gone, retry } = await deliver({
                keys, subject: 'https://localhost.test', now: Date.parse(rows[0]!.now),
                rpc: async (name, args) =>
                  name === 'take_notices'
                    ? (await db.query<{ list: unknown }>('select public.take_notices() as list')).rows[0]!.list
                    : db.query('select public.finish_notices($1, $2)', [args!.p_done, args!.p_gone]),
              })
              if (sent + gone + retry > 0) server.config.logger.info(`Notifikasi contoh: ${sent} terkirim, ${gone} HP dihapus, ${retry} dicoba lagi.`)
            })()
              .catch((error: unknown) => server.config.logger.error(`Notifikasi contoh gagal: ${String(error)}`))
              .finally(() => (busy = false))
          }, 3000)
          server.httpServer?.once('close', () => clearInterval(timer))
        }
        return createGateway(db)
      })()
      gateway.catch((error: unknown) => server.config.logger.error(`Database contoh gagal dibuat: ${String(error)}`))
      server.middlewares.use((req, res, next) => {
        if (!/^\/(auth|rest)\/v1\//.test(req.url ?? '')) return next()
        void (async () => {
          const response = await (await gateway)(await toRequest(req))
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(Buffer.from(await response.arrayBuffer()))
        })().catch(next)
      })
    },
  }
}
