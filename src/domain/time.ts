const longDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const mediumDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const shortDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' })

/** Jakarta selalu UTC+7. Dihitung sendiri karena Intl lambat di HP kalau dipanggil untuk setiap baris daftar. */
const inJakarta = (at: Date) => new Date(at.getTime() + 7 * 3_600_000).toISOString()
/** HI-4: tanggal hari ini di Jakarta, apa pun zona waktu HP. */
export const jakartaDate = (now: Date) => inJakarta(now).slice(0, 10)

export const toInstant = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`)

/** 09:30 menjadi 09.30 */
export const dotted = (time: string) => time.replace(':', '.')
export const formatClock = (at: Date) => dotted(inJakarta(at).slice(11, 16))

/** Tanggal yang sama ditulis berkali-kali di daftar yang panjang, jadi hasilnya diingat. */
function remembered(format: Intl.DateTimeFormat) {
  const known = new Map<string, string>()
  return (date: string) => {
    let written = known.get(date)
    if (written === undefined) known.set(date, (written = format.format(new Date(`${date}T00:00:00Z`))))
    return written
  }
}
export const formatLongDate = remembered(longDate)
export const formatMediumDate = remembered(mediumDate)
export const formatShortDate = remembered(shortDate)
