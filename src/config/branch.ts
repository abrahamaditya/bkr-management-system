export type BranchId = 'arcadia' | 'mdl'

export interface BranchConfig {
  id: BranchId
  name: string
  appTitle: string
  shortTitle: string
  themeColor: string
  /** Warna bilah HP di tema gelap. Sama dengan --sky di index.css. */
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
  }
}

export const BRANCHES: Record<BranchId, BranchConfig> = {
  arcadia: {
    id: 'arcadia',
    name: 'Arcadia',
    appTitle: 'Absensi BKR Arcadia',
    shortTitle: 'BKR Arcadia',
    themeColor: '#FFC46B',
    themeColorDark: '#3B2442',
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
    },
  },
  mdl: {
    id: 'mdl',
    name: 'Modernland',
    appTitle: 'Absensi BKR Modernland',
    shortTitle: 'BKR Modernland',
    themeColor: '#8FD3FF',
    themeColorDark: '#112A54',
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
    },
  },
}

export function isBranchId(value: unknown): value is BranchId {
  return value === 'arcadia' || value === 'mdl'
}
