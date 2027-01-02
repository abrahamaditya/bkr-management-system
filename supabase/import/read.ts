// Membaca hasil ekspor Firestore aplikasi lama. Isinya data pribadi anak, jadi foldernya harus di luar repo.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BranchId } from '../../src/config/branch.ts'
import { dropKids, type Dropped, type OldDrop } from './drop.ts'
import { mergeKids, type Merged, type OldMerge } from './merge.ts'
import { splitParents, type OldParents, type Parents } from './parents.ts'
import { tidyKids, type OldTidy, type Tidied } from './tidy.ts'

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
  /** Pembagian parents menurut orang-tua.json. */
  split?: Parents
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
export type OldReason = 'hilang' | 'rusak' | 'salah_nama'
/** Satu batch kartu dari Google Sheets. Sebab hanya ada kalau kartunya dicetak ulang dan alasannya tercatat. */
export interface OldBatch {
  number: number
  /** Tanggal selesai dicetak, YYYY-MM-DD. */
  printedOn: string
  /** was: ID yang tertulis di kartunya, kalau data dobelnya sudah digabung ke id. */
  kids: { id: string; reason?: OldReason; was?: string }[]
}
/** Satu kakak di pembina.json. Tidak ada di Firestore, jadi filenya boleh tidak ada. */
export interface OldHelper {
  name: string
  /** Tanpa "Kak". */
  nickname?: string
  birthDate?: string
  /** Hanya MDL. Namanya harus sama dengan pasukan di format jadwal. */
  teams?: string[]
  /** PB-8, hanya MDL. 'Belum' di kom dan cool berarti belum ikut. */
  standing?: 'pembina' | 'asisten' | 'aktivis'
  kom?: string
  baptized?: boolean
  cool?: string
}
export interface OldServiceMerge {
  service: string
  into: string
  intoService: string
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
  /** Isi batch-kartu.json. Tidak ada di Firestore, jadi boleh kosong. */
  batches?: OldBatch[]
  /** Data dobel yang sudah digabung menurut gabung-anak.json. */
  merged?: Merged[]
  /** Isian yang penulisannya dirapikan menurut rapikan-anak.json. */
  tidied?: Tidied[]
  /** Anak yang diputuskan dihapus menurut hapus-anak.json. */
  dropped?: Dropped[]
  /** Isi kehadiran-tidak-lengkap.json: ID kegiatan lama dan "tanggal jam nama"-nya. */
  incomplete?: Record<string, string>
  /** Isi kegiatan-digabung.json (PD-15). */
  mergedServices?: Record<string, OldServiceMerge>
  helpers?: OldHelper[]
  /** Hanya untuk server dev: nama pembina yang dipakai akun contohnya. Tidak ikut dipindahkan. */
  localAccounts?: LocalAccounts
}
export type LocalAccounts = Partial<Record<'pembina' | 'superadmin', string>>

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
  const batches = files.includes('batch-kartu.json')
    ? (JSON.parse(await readFile(join(root, folder, 'batch-kartu.json'), 'utf8')) as { batches: OldBatch[] }).batches
    : undefined
  const decided = async <T>(file: string) => (files.includes(file) ? (JSON.parse(await readFile(join(root, folder, file), 'utf8')) as T) : undefined)
  let old: OldData = { branch, exportedOn, kids, services, others, periods, batches }
  const merge = await decided<{ merges: OldMerge[] }>('gabung-anak.json')
  if (merge) old = mergeKids(old, merge.merges)
  // Yang dirapikan isian setelah digabung, jadi urutannya tidak boleh dibalik.
  const tidy = await decided<{ kids: OldTidy }>('rapikan-anak.json')
  if (tidy) old = tidyKids(old, tidy.kids)
  const parents = await decided<{ kids: OldParents }>('orang-tua.json')
  if (parents) old = splitParents(old, parents.kids)
  const incomplete = await decided<{ services: Record<string, string> }>('kehadiran-tidak-lengkap.json')
  if (incomplete) old = { ...old, incomplete: incomplete.services }
  const mergedServices = await decided<{ services: Record<string, OldServiceMerge> }>('kegiatan-digabung.json')
  if (mergedServices) old = { ...old, mergedServices: mergedServices.services }
  const helpers = await decided<{ helpers: OldHelper[]; localAccounts?: LocalAccounts }>('pembina.json')
  if (helpers) old = { ...old, helpers: helpers.helpers, localAccounts: helpers.localAccounts }
  const drop = await decided<{ kids: OldDrop }>('hapus-anak.json')
  return drop ? dropKids(old, drop.kids) : old
}
