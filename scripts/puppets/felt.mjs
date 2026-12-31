// Membuat ulang tekstur kain flanel di src/puppets/felt.webp: serat pendek yang saling menumpuk, tersambung di keempat sisinya.
// node scripts/puppets/felt.mjs
import { join } from 'node:path'
import sharp from 'sharp'

const SIZE = 168
let seed = 7
/** Acak yang selalu sama, jadi gambarnya tidak berubah setiap kali dibuat. */
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}
const at = (x, y) => (((y % SIZE) + SIZE) % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)

const height = new Float32Array(SIZE * SIZE)
for (let i = 0; i < 2800; i++) {
  let x = random() * SIZE
  let y = random() * SIZE
  let angle = random() * Math.PI * 2
  const bend = (random() - 0.5) * 0.22
  const lift = 0.35 + random() * 0.65
  const length = 18 + random() * 34
  for (let step = 0; step < length; step++) {
    const spot = at(Math.round(x), Math.round(y))
    height[spot] = height[spot] * 0.45 + lift
    x += Math.cos(angle)
    y += Math.sin(angle)
    angle += bend
  }
}
const soft = height.map((_, i) => {
  const x = i % SIZE
  const y = (i - x) / SIZE
  let sum = 0
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += height[at(x + dx, y + dy)] * (dx || dy ? 1 : 5)
  return sum / 13
})
// Cahaya dari kiri atas. Hanya bayangan (hitam) dan kilau (putih) yang tembus pandang, jadi warnanya mengikuti yang di bawahnya.
const pixels = new Uint8Array(SIZE * SIZE * 4)
soft.forEach((value, i) => {
  const x = i % SIZE
  const y = (i - x) / SIZE
  const light = (value - soft[at(x - 1, y - 1)]) * 0.34 + (value - 0.75) * 0.1
  pixels.fill(light > 0 ? 255 : 0, i * 4, i * 4 + 3)
  pixels[i * 4 + 3] = Math.min(light > 0 ? 120 : 46, Math.abs(light) * (light > 0 ? 330 : 150))
})
const info = await sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 4 } })
  .webp({ quality: 40, alphaQuality: 35, effort: 6 })
  .toFile(join(import.meta.dirname, '../../src/puppets/felt.webp'))
console.log(`${info.size} bita`)
