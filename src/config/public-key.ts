/**
 * Kunci di hasil build bisa dibaca siapa pun yang membuka aplikasi. Kunci rahasia melewati semua izin database,
 * jadi build berhenti kalau yang diisi kunci itu, atau kunci milik cabang lain.
 */
export function publicKeyProblem(key: string, supabaseUrl: string): string | null {
  if (key.startsWith('sb_publishable_')) return null
  if (key.startsWith('sb_secret_')) return 'VITE_SUPABASE_KEY berisi kunci rahasia. Ganti dengan kunci publishable.'
  try {
    const { role, ref } = JSON.parse(atob(key.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/'))) as { role?: string; ref?: string }
    if (role !== 'anon') return 'VITE_SUPABASE_KEY berisi kunci rahasia. Ganti dengan kunci publishable atau anon.'
    return new URL(supabaseUrl).hostname.startsWith(`${ref}.`) ? null : 'VITE_SUPABASE_KEY milik project Supabase cabang lain.'
  } catch {
    return 'VITE_SUPABASE_KEY tidak dikenali. Salin kunci publishable dari dashboard Supabase.'
  }
}
