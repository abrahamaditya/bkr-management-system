import type { Tint } from '../config/menu'
import type { PuppetName } from './Puppet'

type Look = { tint: Tint; puppet: PuppetName }
/** Warna dan boneka setiap grup di Arcadia, sama di form anak dan di Rekap. */
const GROUPS: Record<string, Look> = {
  Champion: { tint: 'amber', puppet: 'cap' },
  Joyful: { tint: 'blue', puppet: 'curls' },
  Love: { tint: 'pink', puppet: 'buns' },
  Warrior: { tint: 'green', puppet: 'headband' },
}
/** Undefined untuk yang belum punya grup dan nama grup lama. */
export const groupLook = (name: string | null): Look | undefined => (name ? GROUPS[name] : undefined)
