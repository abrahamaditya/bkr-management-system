/** Peringkat setiap angka, dari yang terbesar. Angka yang sama berperingkat sama, lalu peringkat berikutnya dilewati (1, 2, 2, 4). */
export function placesOf(values: number[]): number[] {
  const place = new Map<number, number>()
  ;[...values].sort((a, b) => b - a).forEach((value, i) => place.has(value) || place.set(value, i + 1))
  return values.map((value) => place.get(value)!)
}
