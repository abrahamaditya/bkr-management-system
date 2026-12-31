/** Batas atas sumbu dan garis bantunya, selalu bilangan bulat yang mudah dibaca. */
export function axisTicks(highest: number): number[] {
  const rough = Math.max(1, highest) / 4
  const size = 10 ** Math.floor(Math.log10(Math.max(1, rough)))
  const step = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough) ?? size
  return Array.from({ length: Math.ceil(Math.max(1, highest) / step) + 1 }, (_, i) => i * step)
}

/** Hari pertama dan terakhir satu bulan, dari bentuk 2026-12. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, number] = month.split('-').map(Number) as [number, number]
  return { from: `${month}-01`, to: `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}` }
}

/** Nomor HP Indonesia dalam bentuk yang dipakai WhatsApp. Null kalau bukan nomor HP. */
export function whatsappNumber(mobile: string | null): string | null {
  const digits = (mobile ?? '').replace(/\D/g, '')
  const number = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits
  return /^628\d{7,11}$/.test(number) ? number : null
}

/**
 * LP-3: persen hadir dengan satu angka di belakang koma, supaya 49,6% tidak terbaca 50% di daftar "di bawah 50%".
 * Null kalau belum ada hari kegiatan sejak anak terdaftar.
 */
export const attendancePercent = (present: number, possible: number) =>
  possible === 0 ? null : Math.round((present / possible) * 1000) / 10

/**
 * LP-9: rentang kali hadir di Rekap. Kalau paling banyak hanya 10 kali, misalnya untuk satu bulan, setiap angka punya barisnya sendiri.
 * Rentang lain, termasuk yang saling tumpang tindih, diisi sendiri di lembar daftarnya.
 */
export function timesRanges(highest: number): [number, number][] {
  if (highest <= 10) return Array.from({ length: highest }, (_, i) => [i + 1, i + 1])
  return [[1, 4], [5, 10], ...Array.from({ length: Math.ceil((highest - 10) / 10) }, (_, i): [number, number] => [11 + i * 10, 20 + i * 10])]
}

/** Nilai garis tren di tanggal pertama dan terakhir (kuadrat terkecil). Null kalau titiknya terlalu sedikit untuk disebut tren. */
export function trendLine(dates: string[], values: number[]): [number, number] | null {
  if (values.length < 4) return null
  const days = dates.map((date) => Date.parse(date))
  const mean = (list: number[]) => list.reduce((sum, item) => sum + item, 0) / list.length
  const [x, y] = [mean(days), mean(values)]
  const spread = days.reduce((sum, day) => sum + (day - x) ** 2, 0)
  if (spread === 0) return null
  const slope = days.reduce((sum, day, i) => sum + (day - x) * (values[i]! - y), 0) / spread
  return [Math.max(0, y + slope * (days[0]! - x)), Math.max(0, y + slope * (days.at(-1)! - x))]
}

export interface TrendChange {
  way: 'up' | 'down' | 'flat'
  /** Null kalau garisnya mulai di bawah satu anak. Persennya bisa ribuan atau tidak bisa dihitung. */
  percent: number | null
}
/** LP-13: selisih ujung garis tren dengan awalnya, dibagi awalnya. Di bawah setengah persen dianggap tetap. */
export function trendChange([from, to]: [number, number]): TrendChange {
  const percent = from < 1 ? null : Math.round((Math.abs(to - from) / from) * 100)
  if (percent === 0 || Math.abs(to - from) < 0.05) return { way: 'flat', percent: 0 }
  return { way: to > from ? 'up' : 'down', percent }
}
