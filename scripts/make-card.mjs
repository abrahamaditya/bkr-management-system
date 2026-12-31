// Menyiapkan latar kartu dari desain aslinya: node scripts/make-card.mjs <badge_template.png>
// Ukuran dan warnanya tidak diubah sama sekali, hanya disimpan lebih ringkas.
import sharp from 'sharp'

const source = process.argv[2]
if (!source) throw new Error('Sebutkan letak badge_template.png')
await sharp(source).webp({ lossless: true, effort: 6 }).toFile('src/assets/kartu.webp')
