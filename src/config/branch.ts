export type BranchId = 'arcadia' | 'mdl'

export interface BranchConfig {
  id: BranchId
  name: string
  appTitle: string
  shortTitle: string
  themeColor: string
  /** Warna bilah HP di tema gelap. Keduanya sama dengan --stage di index.css. */
  themeColorDark: string
  /** Database prod cabang ini. Hanya dipakai hasil build. */
  supabaseUrl: string
  features: {
    scan: boolean
    points: boolean
    groups: boolean
    cards: boolean
    followUp: boolean
    serviceSchedule: boolean
    serviceReport: boolean
    shepherding: boolean
    /** KG-11 */
    incompleteAttendance: boolean
    /** KG-13 */
    mergedService: boolean
  }
}

export const BRANCHES: Record<BranchId, BranchConfig> = {
  arcadia: {
    id: 'arcadia',
    name: 'Arcadia',
    appTitle: 'Absensi BKR Arcadia',
    shortTitle: 'BKR Arcadia',
    themeColor: '#F9F5EF',
    themeColorDark: '#19132A',
    supabaseUrl: 'https://jrormguhvscpbkgqrtfc.supabase.co',
    features: {
      scan: false,
      points: true,
      groups: true,
      cards: false,
      followUp: false,
      serviceSchedule: false,
      serviceReport: false,
      shepherding: false,
      incompleteAttendance: false,
      mergedService: false,
    },
  },
  mdl: {
    id: 'mdl',
    name: 'Modernland',
    appTitle: 'Absensi BKR Modernland',
    shortTitle: 'BKR Modernland',
    themeColor: '#F1F4FA',
    themeColorDark: '#12152D',
    supabaseUrl: 'https://vqozaasjzygycttrwjcw.supabase.co',
    features: {
      scan: true,
      points: false,
      groups: false,
      cards: true,
      followUp: true,
      serviceSchedule: true,
      serviceReport: true,
      shepherding: true,
      incompleteAttendance: true,
      mergedService: true,
    },
  },
}

export function isBranchId(value: unknown): value is BranchId {
  return value === 'arcadia' || value === 'mdl'
}
