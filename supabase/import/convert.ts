// Mengubah data aplikasi lama menjadi isi tabel baru. Aturannya PD-1 sampai PD-12 di docs/ATURAN-BISNIS.md.
// Yang diubah, dibuang, atau meragukan selalu masuk findings supaya bisa diperiksa orang.
import { similarKids } from '../../src/domain/kid.ts'
import { SERVICE_PRESETS } from '../../src/domain/service.ts'
import { parentsOf } from './parents.ts'
import type { OldAttendance, OldData, OldPoints, OldReason } from './read.ts'

export type Value = string | number | null
export interface Finding {
  /** Nama sheet di laporan, paling panjang 31 huruf. */
  title: string
  note: string
  columns: string[]
  rows: Value[][]
}
export interface NewKid {
  id: string
  name: string
  birth_date: string | null
  address: string | null
  mobile: string | null
  father_name: string | null
  mother_name: string | null
  guardian_name: string | null
  school: string | null
  group_name: string | null
  card_printed: boolean
  card_delivered: boolean
  created_at: string
}
export interface NewService {
  legacy_id: string
  name: string
  service_date: string
  start_time: string
  period: string | null
  attendance_incomplete: boolean
  merged_into_legacy: string | null
}
export interface NewAttendance {
  legacy_id: string
  kid_id: string
  method: string
  attended_at: string
}
export interface NewPoints {
  kid_id: string
  period: string
  kehadiran: number
  menara_doa: number
  hafalan: number
  jiwa_baru: number
  aktivitas: number
  gemar: string | null
}
export interface NewPrint {
  number: number
  kid_id: string
  reason: OldReason | null
  /** Bukan kartu pertamanya. */
  again: boolean
  /** ID di kartunya kalau dari data dobel. Kartunya tidak berlaku lagi, jadi hanya masuk riwayat anaknya. */
  old_kid_id: string | null
}
export interface NewData {
  kids: NewKid[]
  services: NewService[]
  attendance: NewAttendance[]
  points: NewPoints[]
  batches: { number: number; printed_at: string }[]
  prints: NewPrint[]
  findings: Finding[]
}

const POINT_COLUMNS = { kehadiran: 'kehadiran', menara_doa: 'menaraDoa', hafalan: 'hafalan', jiwa_baru: 'jiwaBaru', aktivitas: 'aktivitas' } as const
export type PointColumn = keyof typeof POINT_COLUMNS
const POINT_LABELS: Record<PointColumn, string> = { kehadiran: 'Kehadiran', menara_doa: 'Menara Doa', hafalan: 'Hafalan', jiwa_baru: 'Jiwa Baru', aktivitas: 'Aktivitas' }
const GEMAR: Record<string, number> = { 'Sangat Rajin': 360, Rajin: 300, Kadang: 150, Jarang: 100, 'Tidak pernah': 0 }
const GROUPS = ['Champion', 'Joyful', 'Love', 'Warrior']
/** Reguler V pindah dari 17.00 ke 16.30 sejak ada Reguler VI, akhir Mei. Minggu sebelum tanggal ini namanya Ibadah Pencurahan Roh Kudus. */
const REGULER_V_MOVED = '2026-05-31'
/** PD-8: tercatat 17.00, padahal ibadahnya mulai 16.30. Reguler V 11 Oktober tidak ikut karena yang 16.30 sudah ada. */
const WRONG_TIMES = new Set([
  '2026-05-24 Ibadah Pencurahan Roh Kudus Reguler V',
  ...['2026-06-14', '2026-06-21', '2026-07-05', '2026-07-12', '2026-09-06'].map((date) => `${date} Ibadah Reguler V`),
])
/** Umur mulai dari sini ditulis di laporan untuk dicek. */
const OLD_AGE = 16

export const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()
export const pairOf = (serviceId: string, kidId: string) => `${serviceId}|${kidId}`
/** "2026-05-03, 10:12:09" menjadi waktu Jakarta. Null kalau formatnya rusak. */
export const moment = (value: string | null | undefined) => {
  const match = /^(\d{4}-\d{2}-\d{2}), (\d{2}:\d{2}:\d{2})$/.exec(value ?? '')
  return match && !Number.isNaN(Date.parse(`${match[1]}T${match[2]}+07:00`)) ? `${match[1]} ${match[2]}+07` : null
}
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value) === true
const ageOn = (birth: string, day: string) => Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0)
export const gemarOf = (points: OldPoints): string | null => {
  const named = clean(points.gemarCategory)
  if (named in GEMAR) return named
  // PO-8: nilai 0 tanpa kategori berarti belum dinilai.
  return points.gemar ? (Object.keys(GEMAR).find((name) => GEMAR[name] === points.gemar) ?? null) : null
}

/** PD-4: kolom nomor HP baru hanya memuat satu nomor. */
export function phoneOf(value: string | null | undefined): { kept: string | null; rest: string[] } {
  const numbers = (value ?? '').split(/[/,;]/).map((part) => part.replace(/[\s().+-]/g, '')).filter(Boolean)
  const valid = numbers.filter((number) => /^\d+$/.test(number))
  return { kept: valid[0] ?? null, rest: [...valid.slice(1), ...numbers.filter((number) => !valid.includes(number))] }
}

function likelyTwins(kids: NewKid[]): [NewKid, NewKid][] {
  const groups = new Map<string, NewKid[]>()
  for (const kid of kids)
    for (const key of [`nama ${kid.name.toLowerCase()}`, kid.birth_date && `lahir ${kid.birth_date}`, kid.mobile && kid.mobile.length >= 9 && `hp ${kid.mobile}`])
      if (key) groups.set(key, [...(groups.get(key) ?? []), kid])
  const pairs = new Map<string, [NewKid, NewKid]>()
  for (const group of groups.values())
    for (const [i, kid] of group.entries()) for (const other of similarKids(kid.name, group.slice(i + 1))) pairs.set(`${kid.id} ${other.id}`, [kid, other])
  return [...pairs.values()]
}

export function convert(old: OldData): NewData {
  const { branch, exportedOn } = old
  const arcadia = branch === 'arcadia'
  const presetTimes = new Map(SERVICE_PRESETS[branch].map((preset) => [preset.name, preset.time]))
  const findings: Finding[] = []
  const report = (title: string, note: string, columns: string[], rows: Value[][]) => {
    if (rows.length > 0) findings.push({ title, note, columns, rows })
  }

  // ---------- Kegiatan ----------
  const services: NewService[] = Object.entries(old.services)
    .map(([legacy_id, service]) => ({
      legacy_id,
      name: clean(service.name),
      service_date: service.date,
      start_time: service.time.slice(0, 5),
      period: arcadia ? (service.period ?? null) : null,
      attendance_incomplete: false,
      merged_into_legacy: null,
    }))
    .sort((a, b) => a.service_date.localeCompare(b.service_date) || a.start_time.localeCompare(b.start_time) || a.legacy_id.localeCompare(b.legacy_id))
  const corrected = branch === 'mdl' ? services.filter((service) => service.start_time === '17:00' && WRONG_TIMES.has(`${service.service_date} ${service.name}`)) : []
  for (const service of corrected) service.start_time = '16:30'
  const taken = new Map<string, string>()
  for (const service of services) {
    if (!service.name || !isDate(service.service_date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(service.start_time)) throw new Error(`Kegiatan ${service.legacy_id}: nama, tanggal, atau jamnya rusak`)
    if (arcadia && !old.periods!.all.includes(service.period ?? '')) throw new Error(`Kegiatan ${service.legacy_id}: periode "${service.period}" tidak dikenal`)
    const key = `${service.name.toLowerCase()}|${service.service_date}|${service.start_time}`
    if (taken.has(key)) throw new Error(`Kegiatan ${service.legacy_id} sama persis dengan ${taken.get(key)} (KG-10)`)
    taken.set(key, service.legacy_id)
  }
  const serviceOf = new Map(services.map((service) => [service.legacy_id, service]))
  // PD-13: hanya kalau kegiatannya masih sama dengan yang diputuskan orang.
  const unmarked: Value[][] = []
  for (const [legacy_id, known] of Object.entries(old.incomplete ?? {})) {
    const service = serviceOf.get(legacy_id)
    if (service && `${service.service_date} ${service.start_time} ${service.name}` === known) service.attendance_incomplete = true
    else unmarked.push([legacy_id, known])
  }
  report('Tanda kehadiran dilewati', 'Ada di kehadiran-tidak-lengkap.json, tetapi kegiatannya sudah berbeda. Tidak ditandai (PD-13).', ['ID kegiatan', 'Yang diperiksa'], unmarked)

  // PD-15: kegiatan yang digabung ke kegiatan lain di tanggal yang sama.
  const skippedMerges: Value[][] = []
  const appliedMerges: Value[][] = []
  if (old.mergedServices && arcadia) throw new Error('Penggabungan kegiatan hanya ada di MDL')
  for (const [legacy_id, item] of Object.entries(old.mergedServices ?? {})) {
    const source = serviceOf.get(legacy_id)
    const target = serviceOf.get(item.into)
    if (
      source &&
      target &&
      source.legacy_id !== target.legacy_id &&
      source.service_date === target.service_date &&
      `${source.service_date} ${source.start_time} ${source.name}` === item.service &&
      `${target.service_date} ${target.start_time} ${target.name}` === item.intoService
    ) {
      source.merged_into_legacy = target.legacy_id
      source.attendance_incomplete = false
      appliedMerges.push([source.service_date, source.name, source.start_time, target.name, target.start_time])
    } else {
      skippedMerges.push([legacy_id, item.service, item.into, item.intoService])
    }
  }
  for (const service of services) {
    if (service.merged_into_legacy && serviceOf.get(service.merged_into_legacy)?.merged_into_legacy) {
      throw new Error(`Kegiatan ${service.legacy_id} digabung berantai ke ${service.merged_into_legacy}`)
    }
  }
  report('Kegiatan digabung', 'Sudah diputuskan di kegiatan-digabung.json (PD-15).', ['Tanggal', 'Kegiatan', 'Jam', 'Digabung ke', 'Jam tujuan'], appliedMerges)
  report('Gabung kegiatan dilewati', 'Ada di kegiatan-digabung.json, tetapi kegiatannya sudah berbeda (PD-15).', ['ID kegiatan', 'Yang diperiksa', 'ID tujuan', 'Tujuan diperiksa'], skippedMerges)

  // ---------- Absen ----------
  // PD-1 dan PD-2: gabungan catatan di data anak dan di kegiatan. Kalau dobel, yang paling awal dipakai.
  const merged = new Map<string, NewAttendance & { inKid: number; inService: number; last: string }>()
  const orphans: Value[][] = []
  const add = (serviceId: string, kidId: string, entry: OldAttendance, source: 'inKid' | 'inService') => {
    const service = serviceOf.get(serviceId)
    if (!service || !old.kids[kidId]) {
      orphans.push([serviceId, kidId, entry.timestamp, service ? 'Anaknya sudah tidak ada' : 'Kegiatannya sudah tidak ada'])
      return
    }
    const attended_at = moment(entry.timestamp) ?? `${service.service_date} ${service.start_time}:00+07`
    const known = merged.get(pairOf(serviceId, kidId))
    if (!known) {
      merged.set(pairOf(serviceId, kidId), { legacy_id: serviceId, kid_id: kidId, method: entry.method, attended_at, inKid: 0, inService: 0, last: attended_at, [source]: 1 })
      return
    }
    known[source]++
    if (attended_at < known.attended_at) Object.assign(known, { attended_at, method: entry.method })
    if (attended_at > known.last) known.last = attended_at
  }
  for (const [kidId, kid] of Object.entries(old.kids)) for (const entry of kid.attendance) add(entry.serviceId, kidId, entry, 'inKid')
  for (const [serviceId, service] of Object.entries(old.services)) for (const entry of service.attendance) add(serviceId, entry.kidId, entry, 'inService')
  const all = [...merged.values()].sort((a, b) => a.attended_at.localeCompare(b.attended_at) || a.kid_id.localeCompare(b.kid_id))
  const describe = (item: NewAttendance): Value[] => {
    const service = serviceOf.get(item.legacy_id)!
    return [service.service_date, service.name, service.start_time, item.kid_id, clean(old.kids[item.kid_id]!.name)]
  }
  const time = (value: string) => value.slice(11, 19)
  const where = ['Tanggal', 'Kegiatan', 'Jam', 'ID anak', 'Nama']

  report('Absen dipulihkan', 'Ada di data anak, tetapi hilang dari daftar hadir kegiatannya. Ikut dipindahkan (PD-1).', [...where, 'Waktu absen', 'Cara'],
    all.filter((item) => item.inService === 0).map((item) => [...describe(item), time(item.attended_at), item.method]))
  report('Absen hanya di kegiatan', 'Ada di daftar hadir kegiatan, tetapi tidak ada di data anaknya. Ikut dipindahkan (PD-1).', [...where, 'Waktu absen', 'Cara'],
    all.filter((item) => item.inKid === 0).map((item) => [...describe(item), time(item.attended_at), item.method]))
  report('Absen dobel', 'Tercatat lebih dari sekali di kegiatan yang sama. Dijadikan satu, memakai waktu paling awal (PD-2).', [...where, 'Dipakai', 'Paling akhir', 'Jumlah catatan'],
    all.filter((item) => Math.max(item.inKid, item.inService) > 1).map((item) => [...describe(item), time(item.attended_at), time(item.last), Math.max(item.inKid, item.inService)]))
  report('Absen tanpa pasangan', 'Anak atau kegiatannya sudah dihapus. Tidak dipindahkan.', ['ID kegiatan', 'ID anak', 'Waktu', 'Sebab'], orphans)
  report('Absen hanya di global', 'Hanya ada di koleksi global-attendance. Tidak dipindahkan, perlu dicek.', ['ID kegiatan', 'ID anak'],
    old.others.filter((item) => !merged.has(pairOf(item.serviceId, item.kidId))).map((item) => [item.serviceId, item.kidId]))

  // Anak hasil gabungan bisa saja kemudian dihapus (PD-12).
  const dropped = old.dropped ?? []
  const gone = new Map(dropped.map((item) => [item.id, item.name]))
  report('Data dobel digabung', 'Sudah diputuskan di gabung-anak.json. Absennya pindah ke ID yang dipertahankan (PD-9).',
    ['ID anak', 'Nama', 'ID digabung', 'Nama digabung', 'Absen dipindahkan', 'Absen di kegiatan yang sama'],
    (old.merged ?? []).map((item) => [item.keep, clean(old.kids[item.keep]?.name ?? gone.get(item.keep)), item.remove, clean(item.name), item.moved, item.duplicate]))
  const tidied = old.tidied ?? []
  report('Penulisan dirapikan', 'Sudah diperiksa di rapikan-anak.json. Maknanya tetap (PD-10).', ['ID anak', 'Isian', 'Sebelum', 'Sesudah'],
    tidied.filter((item) => item.done).map((item) => [item.id, item.label, item.from, item.to]))
  report('Perapian dilewati', 'Isian di ekspor sudah berbeda dari yang diperiksa, jadi dibiarkan apa adanya (PD-10).', ['ID anak', 'Isian', 'Isi sekarang', 'Usulan'],
    tidied.filter((item) => !item.done).map((item) => [item.id, item.label, item.from, item.to]))
  report('Anak dihapus', 'Sudah diputuskan di hapus-anak.json. Belum pernah hadir dan kartunya belum dicetak (PD-12).', ['ID anak', 'Nama'],
    dropped.filter((item) => !item.kept).map((item) => [item.id, item.name]))
  report('Penghapusan dilewati', 'Ada di hapus-anak.json, tetapi keadaannya sudah berbeda dari yang diperiksa. Anaknya tetap dipindahkan (PD-12).', ['ID anak', 'Nama', 'Sebab'],
    dropped.filter((item) => item.kept).map((item) => [item.id, item.name, item.kept]))

  const visits = new Map<string, NewAttendance[]>()
  for (const item of all) visits.set(item.kid_id, [...(visits.get(item.kid_id) ?? []), item])

  // ---------- Anak ----------
  const phones: Value[][] = []
  const births: Value[][] = []
  const joined: Value[][] = []
  const groups: Value[][] = []
  const cards: Value[][] = []
  const kids = Object.entries(old.kids)
    .map(([id, kid]): NewKid => {
      const name = clean(kid.name)
      const { kept, rest } = phoneOf(kid.mobile)
      if (rest.length > 0) phones.push([id, name, clean(kid.mobile), kept, 'Dua nomor. Yang pertama dipakai, sisanya hanya ada di laporan ini.'])
      else if (kept && (kept.length < 9 || kept.length > 13)) phones.push([id, name, clean(kid.mobile), kept, 'Panjangnya tidak wajar untuk nomor HP. Dipindahkan apa adanya.'])

      const birth = clean(kid.birthDate)
      const valid = isDate(birth) && birth >= '2000-01-01' && birth <= exportedOn
      if (birth && !valid) births.push([id, name, birth, null, 'Tidak masuk akal, jadi dikosongkan.'])
      else if (birth && ageOn(birth, exportedOn) >= OLD_AGE) births.push([id, name, birth, ageOn(birth, exportedOn), 'Dipindahkan apa adanya.'])

      let created = moment(kid.createdAt)
      if (!created) {
        // PD-6
        const first = visits.get(id)?.map((item) => serviceOf.get(item.legacy_id)!.service_date).sort()[0] ?? exportedOn
        created = `${first} 00:00:00+07`
        joined.push([id, name, first])
      }

      const group = clean(kid.groupClass)
      const known = arcadia && GROUPS.includes(group)
      if (arcadia && !known) groups.push([id, name, group || null, visits.get(id)?.length ?? 0])

      const printed = !arcadia && kid.isPrinted === true
      const delivered = !arcadia && kid.isDelivered === true
      if (delivered && !printed) cards.push([id, name])
      return {
        id, name,
        birth_date: valid ? birth : null,
        address: clean(kid.address) || null,
        mobile: kept,
        ...parentsOf(kid),
        school: clean(kid.school) || null,
        group_name: known ? group : null,
        card_printed: printed,
        card_delivered: delivered && printed,
        created_at: created,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))

  report('Orang tua dipisah', 'Papi dan mami menurut orang-tua.json (PD-11).', ['ID anak', 'Nama', 'Tertulis', 'Papi', 'Mami', 'Lainnya'],
    kids.filter((kid) => kid.father_name || kid.mother_name).map((kid) => [kid.id, kid.name, clean(old.kids[kid.id]!.parents), kid.father_name, kid.mother_name, kid.guardian_name]))
  report('Orang tua di Lainnya', 'Wali, atau belum diketahui papi atau mami. Dibetulkan dari form anak (PD-11).', ['ID anak', 'Nama', 'Lainnya'],
    kids.filter((kid) => kid.guardian_name).map((kid) => [kid.id, kid.name, kid.guardian_name]))
  report('Mungkin dobel', 'Namanya sama, atau mirip dengan tanggal lahir atau nomor HP yang sama. Tidak digabung otomatis. Kalau memang anak yang sama, gabungkan dari profil anak di aplikasi baru (PD-7).',
    ['ID 1', 'Nama 1', 'Tanggal lahir 1', 'Nomor HP 1', 'Absen 1', 'ID 2', 'Nama 2', 'Tanggal lahir 2', 'Nomor HP 2', 'Absen 2'],
    likelyTwins(kids).map((pair) => pair.flatMap((kid) => [kid.id, kid.name, kid.birth_date, kid.mobile, visits.get(kid.id)?.length ?? 0])))
  report('Tanggal lahir kosong', 'Umurnya belum bisa dihitung. Kelas lama ditulis untuk membantu mengira umurnya, lalu tidak dipindahkan (PD-5).',
    ['ID anak', 'Nama', 'Kelas lama', 'Orang tua', 'Nomor HP', 'Jumlah absen'],
    kids.filter((kid) => !kid.birth_date).map((kid) => [kid.id, kid.name, clean(old.kids[kid.id]!.grade) || null, clean(old.kids[kid.id]!.parents) || null, kid.mobile, visits.get(kid.id)?.length ?? 0]))
  report('Tanggal lahir perlu dicek', `Umurnya ${OLD_AGE} tahun ke atas atau tanggalnya tidak masuk akal.`, ['ID anak', 'Nama', 'Tertulis', 'Umur', 'Penanganan'], births)
  report('Nomor HP perlu dicek', 'Dua nomor dalam satu kolom, atau kurang dari 9 atau lebih dari 13 angka (PD-4).', ['ID anak', 'Nama', 'Tertulis', 'Dipindahkan', 'Penanganan'], phones)
  report('Tanggal daftar kosong', 'Diisi tanggal pertama kali hadir (PD-6).', ['ID anak', 'Nama', 'Diisi'], joined)
  report('Tanpa grup', 'Grupnya kosong atau tidak dikenal.', ['ID anak', 'Nama', 'Tertulis', 'Jumlah absen'], groups)
  report('Kartu belum dicetak', 'Tercatat sudah diambil padahal belum dicetak. Dipindahkan sebagai belum dicetak dan belum diambil (KR-2).', ['ID anak', 'Nama'], cards)

  const counts = new Map<string, number>()
  for (const item of all) counts.set(item.legacy_id, (counts.get(item.legacy_id) ?? 0) + 1)
  report('Jam kegiatan dibetulkan', 'Tercatat 17.00, padahal ibadahnya mulai 16.30 (PD-8).', ['Tanggal', 'Kegiatan', 'Jam lama', 'Jam baru', 'Jumlah hadir'],
    corrected.map((service) => [service.service_date, service.name, '17:00', service.start_time, counts.get(service.legacy_id) ?? 0]))
  report('Kegiatan perlu dicek', 'Tidak ada yang hadir, atau jamnya berbeda dari jam biasanya (KG-3). Dipindahkan apa adanya (PD-7).', ['Tanggal', 'Kegiatan', 'Jam', 'Jumlah hadir', 'Yang perlu dicek'],
    services.flatMap((service) => {
      if (service.merged_into_legacy) return []
      const count = counts.get(service.legacy_id) ?? 0
      const usual = service.name === 'Ibadah Reguler V' && service.service_date < REGULER_V_MOVED ? '17:00' : presetTimes.get(service.name)
      const doubts = [count === 0 && 'Tidak ada yang hadir', usual && usual !== service.start_time && `Biasanya jam ${usual.replace(':', '.')}`].filter(Boolean).join('. ')
      return doubts ? [[service.service_date, service.name, service.start_time, count, doubts]] : []
    }))

  report('Pembina belum lengkap', `Belum ada tanggal lahir${arcadia ? '' : ' atau pasukannya'} di pembina.json. Dilengkapi dari Daftar Pembina (PD-14).`, ['Nama', 'Tanggal lahir', 'Pasukan'],
    (old.helpers ?? []).filter((helper) => !helper.birthDate || (!arcadia && !helper.teams?.length)).map((helper) => [clean(helper.name), helper.birthDate ?? null, helper.teams?.join(', ') || null]))

  // ---------- Poin ----------
  const points: NewPoints[] = []
  const beyondAttendance: Value[][] = []
  const wrongTotals: Value[][] = []
  if (arcadia)
    for (const { id, name } of kids)
      for (const [period, value] of Object.entries(old.kids[id]!.points ?? {})) {
        if (!old.periods!.all.includes(period)) throw new Error(`Anak ${id}: periode poin "${period}" tidak dikenal`)
        const row: NewPoints = { kid_id: id, period, kehadiran: 0, menara_doa: 0, hafalan: 0, jiwa_baru: 0, aktivitas: 0, gemar: gemarOf(value) }
        const fromAttendance = { kehadiran: 0, menara_doa: 0 } as Record<PointColumn, number>
        for (const item of visits.get(id) ?? []) {
          const service = serviceOf.get(item.legacy_id)!
          if (service.period === period) fromAttendance[service.name.includes('Menara Doa') ? 'menara_doa' : 'kehadiran'] += 10
        }
        for (const [column, field] of Object.entries(POINT_COLUMNS) as [PointColumn, keyof OldPoints][]) {
          row[column] = Number(value[field] ?? 0)
          const change = row[column] - (fromAttendance[column] ?? 0)
          if (change !== 0) beyondAttendance.push([id, name, period, POINT_LABELS[column], change, row[column]])
        }
        points.push(row)
        const total = row.kehadiran + row.menara_doa + row.hafalan + row.jiwa_baru + row.aktivitas + (row.gemar ? GEMAR[row.gemar]! : 0)
        if (total !== (value.totalPoints ?? 0)) wrongTotals.push([id, name, period, value.totalPoints ?? 0, total])
      }
  report('Total poin berbeda', 'Total di aplikasi lama tidak sama dengan jumlah kategorinya. Yang dipakai jumlah kategori (PO-9).', ['ID anak', 'Nama', 'Periode', 'Total lama', 'Total baru'], wrongTotals)
  report('Poin di luar absen', 'Poin yang diisi tangan, atau absennya tidak tercatat di aplikasi lama. Dipindahkan apa adanya (PD-3).',
    ['ID anak', 'Nama', 'Periode', 'Kategori', 'Selisih dari absen', 'Poin'],
    beyondAttendance)

  // ---------- Batch kartu ----------
  const batches = (old.batches ?? []).map(({ number, printedOn }) => ({ number, printed_at: `${printedOn} 12:00:00+07` }))
  const prints: NewPrint[] = []
  if (old.batches) {
    if (arcadia) throw new Error('Kartu hanya ada di MDL')
    const printed = new Set<string>()
    for (const [i, batch] of old.batches.entries()) {
      if (batch.number !== i + 1) throw new Error(`Batch ${batch.number}: nomornya harus berurutan mulai dari 1`)
      if (!isDate(batch.printedOn) || batch.printedOn > exportedOn || batch.printedOn < (old.batches[i - 1]?.printedOn ?? '')) throw new Error(`Batch ${batch.number}: tanggal cetaknya salah`)
      const inside = new Set<string>()
      for (const { id: kid_id, reason, was } of batch.kids) {
        const id = was ?? kid_id
        if (!old.kids[kid_id]) throw new Error(`Batch ${batch.number}: anak ${id} tidak ada di data`)
        if (inside.has(id)) throw new Error(`Batch ${batch.number}: anak ${id} tertulis dua kali`)
        inside.add(id)
        prints.push({ number: batch.number, kid_id, reason: reason ?? null, again: printed.has(id), old_kid_id: was ?? null })
      }
      for (const id of inside) printed.add(id)
    }
    report('Batch dan status kartu', 'Status kartunya tidak cocok dengan daftar batch. Statusnya dipindahkan apa adanya.', ['ID anak', 'Nama', 'Yang perlu dicek'],
      kids.flatMap((kid) => (kid.card_printed === printed.has(kid.id) ? [] : [[kid.id, kid.name, kid.card_printed ? 'Sudah dicetak, tetapi tidak ada di batch mana pun' : 'Ada di batch, tetapi belum tercatat dicetak']])))
  }

  return {
    kids, services, points, batches, prints, findings,
    attendance: all.map(({ legacy_id, kid_id, method, attended_at }) => ({ legacy_id, kid_id, method, attended_at })),
  }
}
