import { trendChange, trendLine, type TrendChange } from '../domain/report'
import { text } from '../text/id'

const copy = text.report.trend
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })

export interface Trend {
  line: [number, number]
  way: TrendChange['way']
  /** Naik, Turun, atau Tetap. */
  label: string
  /** Berapa persen. Kalau garisnya mulai dari hampir nol, ditulis angka awalnya. */
  value: string | null
  /** Asal persennya, dalam jumlah anak. */
  range: string
}

/** LP-13: garis tren dengan angkanya, dipakai di layar dan di PDF. Null kalau titiknya terlalu sedikit. */
export function trendOf(dates: string[], values: number[]): Trend | null {
  const line = trendLine(dates, values)
  if (!line) return null
  const { way, percent } = trendChange(line)
  const [from, to] = line.map((value) => number.format(value)) as [string, string]
  return {
    line, way,
    label: copy[way],
    value: way === 'flat' ? null : percent === null ? copy.from(from) : `${number.format(percent)}%`,
    range: copy.range(from, to),
  }
}
