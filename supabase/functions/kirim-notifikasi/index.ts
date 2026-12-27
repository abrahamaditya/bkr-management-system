// Dipanggil database setiap ada notifikasi yang siap dikirim (private.wake_sender).
// Fungsi ini tidak menerima masukan apa pun dan hanya mengirim yang sudah waktunya, jadi aman dipanggil siapa saja.
import { deliver } from '../_shared/deliver.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: () => Promise<Response>): void }

function setting(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} belum diisi di Edge Function secrets.`)
  return value
}
/** Kunci rahasia yang baru dibaca dulu. service_role lama masih dipakai project yang belum pindah. */
function databaseHeaders(): Record<string, string> {
  const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>
  if (secrets.default) return { apikey: secrets.default }
  const legacy = setting('SUPABASE_SERVICE_ROLE_KEY')
  return { apikey: legacy, authorization: `Bearer ${legacy}` }
}

Deno.serve(async () => {
  try {
    const result = await deliver({
      keys: { publicKey: setting('VAPID_PUBLIC_KEY'), privateKey: setting('VAPID_PRIVATE_KEY') },
      subject: setting('VAPID_SUBJECT'),
      rpc: async (name, args = {}) => {
        const response = await fetch(`${setting('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
          method: 'POST',
          headers: { ...databaseHeaders(), 'content-type': 'application/json' },
          body: JSON.stringify(args),
        })
        if (!response.ok) throw new Error(`${name} gagal: ${response.status}`)
        const answer = await response.text()
        return answer ? JSON.parse(answer) : null
      },
    })
    return Response.json(result)
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'gagal' }, { status: 500 })
  }
})
