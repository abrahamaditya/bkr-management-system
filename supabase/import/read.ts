// Membaca hasil ekspor Firestore aplikasi lama. Isinya data pribadi anak, jadi foldernya harus di luar repo.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BranchId } from '../../src/config/branch.ts'

export interface OldAttendance {
  method: string
  timestamp: string
}
export interface OldPoints {
  kehadiran?: number
  menaraDoa?: number
  hafalan?: number
  jiwaBaru?: number
  aktivitas?: number
  gemar?: number
  gemarCategory?: string | null
  totalPoints?: number
}
export interface OldKid {
  name: string
  birthDate?: string | null
  address?: string | null
  mobile?: string | null
  parents?: string | null
  school?: string | null
  grade?: string | null
  groupClass?: string | null
  isPrinted?: boolean
  isDelivered?: boolean
  createdAt?: string | null
  attendance: (OldAttendance & { serviceId: string })[]
  points?: Record<string, OldPoints>
}
export interface OldService {
  name: string
  date: string
  time: string
  period?: string | null
  attendance: (OldAttendance & { kidId: string })[]
}
export interface OldData {
  branch: BranchId
  /** Tanggal ekspor, YYYY-MM-DD. */
  exportedOn: string
  kids: Record<string, OldKid>
  services: Record<string, OldService>
  /** Hanya untuk mencari absen yang tidak tercatat di dua tempat lain. */
  others: { serviceId: string; kidId: string }[]
  /** Kosong untuk MDL. */
  periods: { all: string[]; closedAt: string } | null
}

const SOURCE: Record<BranchId, { folder: string; project: string }> = {
  arcadia: { folder: 'Arcadia', project: 'absensi-bkr-arcadia-prod' },
  mdl: { folder: 'Modernland', project: 'absensi-bkr-modernland-p-f768c' },
}

export async function readExport(root: string, branch: BranchId): Promise<OldData> {
  const { folder, project } = SOURCE[branch]
  const files = await readdir(join(root, folder))
  let exported = 0
  const load = async <T>(collection: string): Promise<Record<string, T>> => {
    const file = files.find((name) => name.startsWith(collection) && name.endsWith('.json'))
    if (!file) throw new Error(`File ${collection}*.json tidak ada di ${join(root, folder)}`)
    const { meta, data } = JSON.parse(await readFile(join(root, folder, file), 'utf8'))
    if (meta?.projectId !== project) throw new Error(`${file} berasal dari project ${meta?.projectId}, seharusnya ${project}`)
    exported = Math.max(exported, meta.creationTime)
    return data
  }
  const kids = await load<OldKid>('kids')
  const services = await load<OldService>('services')
  const others = Object.values(await load<{ serviceId: string; kidId: string }>('global-attend'))
  let periods: OldData['periods'] = null
  if (branch === 'arcadia') {
    const config = (await load<{ activePeriod: string; allPeriods: string[]; updatedAt: string }>('config')).arcadia
    if (!config || config.allPeriods.at(-1) !== config.activePeriod) throw new Error('Periode aktif di config.json tidak sama dengan periode terakhir')
    periods = { all: config.allPeriods, closedAt: config.updatedAt }
  }
  const exportedOn = new Date(exported * 1000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })
  return { branch, exportedOn, kids, services, others, periods }
}
