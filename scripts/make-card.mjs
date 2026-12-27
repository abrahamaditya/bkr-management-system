// Menyiapkan latar kartu dari desain aslinya: node scripts/make-card.mjs <badge.png>
// Desainnya 75 x 110 mm. Hasilnya 600 titik per inci, cukup tajam untuk dicetak dan ringan untuk diunduh.
import sharp from 'sharp'

const source = process.argv[2]
if (!source) throw new Error('Sebutkan letak badge.png')
await sharp(source)
  .resize(1772, 2598, { fit: 'fill' })
  .jpeg({ quality: 86, chromaSubsampling: '4:4:4', mozjpeg: true })
  .toFile('src/assets/kartu.jpg')
