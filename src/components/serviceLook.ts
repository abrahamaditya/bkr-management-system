import type { Tint } from '../config/menu'
import type { PuppetName } from './Puppet'

type Look = { tint: Tint; puppet: PuppetName }

/** Ibadah Reguler I sampai VI punya warna dan boneka sendiri, jadi mudah dibedakan sekilas. Baju bonekanya sewarna. */
const NUMBERED: Record<string, Look> = {
  I: { tint: 'amber', puppet: 'braids' },
  II: { tint: 'pink', puppet: 'buns' },
  III: { tint: 'green', puppet: 'curls' },
  IV: { tint: 'blue', puppet: 'quiff' },
  V: { tint: 'purple', puppet: 'headband' },
  VI: { tint: 'pink', puppet: 'cap' },
}

/** Satu warna dan satu boneka untuk setiap jenis kegiatan, sama di semua layar. */
export function serviceLook(name: string): Look {
  if (/english/i.test(name)) return { tint: 'cyan', puppet: 'glasses' }
  if (/menara doa/i.test(name)) return { tint: 'purple', puppet: 'long' }
  if (/sore/i.test(name)) return { tint: 'pink', puppet: 'cap' }
  if (/pagi/i.test(name)) return { tint: 'amber', puppet: 'braids' }
  const number = /\b(VI|IV|V|I{1,3})$/.exec(name.trim())?.[1]
  if (/ibadah/i.test(name)) return (number && NUMBERED[number]) || { tint: 'blue', puppet: 'quiff' }
  return { tint: 'green', puppet: 'beanie' }
}
