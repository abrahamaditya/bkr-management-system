// Membuat kunci notifikasi untuk satu cabang: npm run kunci-notifikasi
// Setiap cabang dan setiap lingkungan memakai kuncinya sendiri. Mengganti kunci membuat semua kakak perlu menyalakan ulang notifikasi.
import { createVapidKeys } from '../supabase/functions/_shared/webpush.ts'

const { publicKey, privateKey } = await createVapidKeys()
console.log(`Untuk .env cabang itu (boleh terlihat umum):
VITE_VAPID_PUBLIC_KEY=${publicKey}

Untuk Edge Function secrets di dashboard Supabase:
VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
VAPID_SUBJECT=mailto:<alamat email pengurus>

VAPID_PRIVATE_KEY rahasia. Simpan di Supabase saja, jangan di Git atau chat.`)
