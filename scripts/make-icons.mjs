// Membuat ikon PWA dari logo BKR: node scripts/make-icons.mjs <logo.webp>
import sharp from 'sharp'

const source = process.argv[2] ?? 'public/logo-bkr.webp'
const clear = { r: 255, g: 255, b: 255, alpha: 0 }
const white = { r: 255, g: 255, b: 255, alpha: 1 }
const logo = (size) => sharp(source).resize(size, size, { fit: 'contain', background: clear }).png().toBuffer()

async function icon(file, size, scale, background) {
  const inner = Math.round(size * scale)
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: await logo(inner), gravity: 'centre' }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(`public/${file}`)
}

await Promise.all([
  icon('icon-192.png', 192, 1, clear),
  icon('icon-512.png', 512, 1, clear),
  icon('icon-maskable-512.png', 512, 0.78, white),
  icon('apple-touch-icon.png', 180, 0.9, white),
])
