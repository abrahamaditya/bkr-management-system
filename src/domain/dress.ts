/** Nama warna yang biasa dipakai di dress code. Yang lebih khusus di atas, supaya "biru tua" tidak terbaca sebagai "biru". */
const COLORS: [RegExp, string][] = [
  [/merah muda|pink/, '#ff93c6'],
  [/merah (?:tua|marun)|marun|maroon|burgundy/, '#94283b'],
  [/biru (?:tua|dongker)|dongker|navy/, '#2a3f8f'],
  [/biru muda|baby blue/, '#9fd3ff'],
  [/hijau tosca|tosca|toska|teal/, '#2fc3bd'],
  [/denim|jeans?/, '#4f74ab'],
  [/merah|red/, '#f25555'],
  [/putih|white/, '#ffffff'],
  [/biru|blue/, '#3f8cff'],
  [/kuning|yellow/, '#ffd23f'],
  [/hijau|green/, '#43c581'],
  [/ungu|lilac|purple/, '#ab8df6'],
  [/oranye|orange|oren|jingga/, '#ff9a3c'],
  [/hitam|black/, '#34344a'],
  [/abu(?:-abu| abu)?|gr[ae]y/, '#aeb4c4'],
  [/cokelat|coklat|brown/, '#a97650'],
  [/krem|cream|beige/, '#f3dfb9'],
  [/emas|gold/, '#e6bb42'],
  [/perak|silver/, '#ccd2dd'],
]
const RAINBOW = ['#f25555', '#ff9a3c', '#ffd23f', '#43c581', '#3f8cff', '#ab8df6']

/** Warna baju untuk satu dress code, menurut urutan ditulisnya. Kosong kalau tidak ada nama warna di dalamnya. */
export function dressColors(dressCode: string): string[] {
  let rest = dressCode.toLowerCase()
  if (/colou?rful|warna[- ]?warni|pelangi|rainbow/.test(rest)) return RAINBOW
  const found: [number, string][] = []
  for (const [name, color] of COLORS)
    // Panjang tulisannya dipertahankan supaya urutannya tetap benar.
    rest = rest.replace(new RegExp(`\\b(?:${name.source})\\b`, 'g'), (match, at: number) => {
      found.push([at, color])
      return ' '.repeat(match.length)
    })
  return [...new Set(found.sort(([a], [b]) => a - b).map(([, color]) => color))]
}
