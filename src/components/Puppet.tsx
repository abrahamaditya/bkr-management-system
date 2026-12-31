// Boneka tangan 3D, satu untuk setiap ibadah. Gambarnya dibuat oleh scripts/puppets/render.mjs.
import { TINTS, type Tint } from '../config/menu'
import '../puppets/puppets.css'

export type PuppetName = 'braids' | 'buns' | 'curls' | 'quiff' | 'headband' | 'cap' | 'glasses' | 'long' | 'beanie'

/** Tepi yang memotong badan bonekanya. Ukuran dan letaknya ada di puppets.css. */
type Place = 'card' | 'pair' | 'free' | 'row' | 'tile' | 'choice' | 'panel' | 'hero' | 'box'
/** Hanya yang sedang jadi perhatian yang bergerak, supaya daftar panjang tetap tenang dan ringan. */
const MOVING: Place[] = ['card', 'pair', 'free', 'panel', 'hero']

const PICTURES = import.meta.glob<string>('../puppets/*.webp', { eager: true, query: '?url', import: 'default' })
export const picture = (name: string) => PICTURES[`../puppets/${name}.webp`]!

type Mood = 'open' | 'happy'

export function Puppet({ puppet, tint, place, mood = 'open', className = '' }: { puppet: PuppetName; tint: Tint; place: Place; mood?: Mood; className?: string }) {
  const moving = MOVING.includes(place) || (place === 'choice' && mood === 'happy')
  return (
    <span className={`puppet puppet-${place} ${className}`} style={place === 'box' ? { background: TINTS[tint][0] } : undefined}>
      <img src={picture(mood === 'open' ? puppet : `${puppet}-${mood}`)} alt="" draggable={false} className={moving ? `move-${puppet}` : undefined} />
    </span>
  )
}
