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
