// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { convert, phoneOf } from '../import/convert'
import { compare, load } from '../import/load'
import { dropKids } from '../import/drop'
import { mergeKids } from '../import/merge'
import { splitParents, type OldParents } from '../import/parents'
import { readExport, type OldAttendance, type OldData, type OldHelper, type OldKid, type OldPoints, type OldService } from '../import/read'
import { writeReport } from '../import/report'
import { tidyKids, type OldTidy } from '../import/tidy'
import { seedAroundExport } from '../local/seed'
import { openDatabase, type TestDatabase } from './harness'

const arcadia = __BRANCH__ === 'arcadia'
let t: TestDatabase
beforeEach(async () => {
  t = await openDatabase(__BRANCH__)
}, 60_000)
afterEach(() => t.db.close())

const db = { query: async <T,>(sql: string, params?: unknown[]) => t.db.query<T>(sql, params) }
const at = (day: string, time: string, method = 'Manual'): OldAttendance => ({ timestamp: `${day}, ${time}`, method })
const kid = (name: string, more: Partial<OldKid> = {}): OldKid => ({
  name, birthDate: '2018-02-03', address: 'Jl. Contoh No. 1', mobile: '081200001111', parents: 'Ibu Contoh', school: 'SD Contoh', grade: '2 SD', groupClass: arcadia ? 'Love' : '',
  isPrinted: false, isDelivered: false, createdAt: '2026-05-01, 09:00:00', attendance: [], ...more,
})
const service = (name: string, date: string, time: string, period: string, attendance: OldService['attendance'] = []): OldService => ({ name, date, time, period, attendance })

/** Dua kegiatan di periode lama, satu di periode baru. Absen Budi yang bermasalah. */
const [ANDI, BUDI] = ['AAAA-0001', 'BBBB-0002']
function sample(): OldData {
  return {
    branch: __BRANCH__,
    exportedOn: '2026-12-24',
    periods: arcadia ? { all: ['2025-26', '2026-27'], closedAt: '2026-09-04, 20:00:05' } : null,
    services: {
      'S-1': service('Ibadah  Pagi ', '2026-05-03', '10:00', '2025-26', [{ kidId: ANDI, ...at('2026-05-03', '10:01:00') }, { kidId: BUDI, ...at('2026-05-03', '10:05:00', 'Scan QR') }, { kidId: BUDI, ...at('2026-05-03', '10:04:00') }]),
      'S-2': service('Menara Doa', '2026-05-10', '18:07', '2025-26', [{ kidId: ANDI, ...at('2026-05-10', '18:00:00') }]),
      'S-3': service('Ibadah Pagi', '2026-09-06', '10:00', '2026-27'),
    },
    kids: {
      [ANDI]: kid('Angela  Contoh ', { attendance: [{ serviceId: 'S-1', ...at('2026-05-03', '10:01:00') }, { serviceId: 'S-2', ...at('2026-05-10', '18:00:00') }] }),
      // S-3 hilang dari daftar kegiatan, seperti kegiatan yang tertimpa di aplikasi lama (X-2).
      [BUDI]: kid('Budi Contoh', { attendance: [{ serviceId: 'S-1', ...at('2026-05-03', '10:05:00', 'Scan QR') }, { serviceId: 'S-3', ...at('2026-09-06', '10:10:00') }] }),
    },
    others: [],
  }
}
async function move(old: OldData) {
  const data = convert(old)
  await load(db, old, data)
  return data
}
const attendance = async () =>
  (await t.db.query<{ r: string }>(`select s.legacy_id || ' ' || a.kid_id || ' ' || to_char(a.attended_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS') || ' ' || a.method as r
    from public.attendance a join public.services s on s.id = a.service_id order by 1`)).rows.map((row) => row.r)

const clock = async () => (await t.db.query<{ r: string }>(`select to_char(private.clock() at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') as r`)).rows[0]!.r

describe('Server dev dengan DATA_ASLI', () => {
  it('data anak tetap persis isi ekspornya, dan yang karangan hanya pembina, kegiatan di hari contoh, dan kegiatan dari jadwalnya', async () => {
    await move(sample())
    const before = await attendance()
    await seedAroundExport(t.db, __BRANCH__)
    expect(await attendance()).toEqual(before)
    const { rows } = await t.db.query<{ kids: string[]; services: string[]; scheduled: string[] | null; helpers: number }>(`select
      (select array_agg(id order by id) from public.kids) as kids,
      (select array_agg(service_date || ' ' || name order by service_date, name) from public.services where legacy_id is null and roster_block is null) as services,
      (select array_agg(distinct service_date::text order by service_date::text) from public.services where roster_block is not null) as scheduled,
      (select count(*)::integer from public.helpers) as helpers`)
    expect(rows[0]).toEqual({
      kids: [ANDI, BUDI],
      services: ['2026-12-27 Ibadah Pagi'],
      // JD-12: hanya di MDL, mulai dari hari contoh.
      scheduled: arcadia ? null : ['2026-12-27', '2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'],
      helpers: arcadia ? 12 : 36,
    })
    expect(await clock()).toBe('2026-12-27 09:20')
  })
  it('kegiatan asli di hari contoh tidak ditambah kegiatan karangan, dan jamnya setelah absen terakhir', async () => {
    const old = sample()
    old.services['S-4'] = service('Ibadah Sore', '2026-12-27', '18:30', '2026-27', [{ kidId: ANDI, ...at('2026-12-27', '18:48:00') }])
    await move(old)
    const before = await attendance()
    await seedAroundExport(t.db, __BRANCH__)
    expect(await attendance()).toEqual(before)
    const { rows } = await t.db.query<{ name: string }>(`select name from public.services where service_date = '2026-12-27'`)
    expect(rows).toEqual([{ name: 'Ibadah Sore' }])
    expect(await clock()).toBe('2026-12-27 18:53')
  })
  it('PD-14 pembina asli tidak dicampur pembina karangan, dan akun contohnya memakai pembina yang disebut', async () => {
    await move({ ...sample(), helpers: HELPERS })
    await seedAroundExport(t.db, __BRANCH__, { superadmin: 'Kiki Contoh Lestari' })
    expect(await helpers()).toEqual(HELPERS.map((helper) => helper.name).sort())
    const { rows } = await t.db.query('select p.role, p.nickname, h.name from public.profiles p left join public.helpers h on h.id = p.helper_id order by p.status, p.role')
    expect(rows).toEqual(expect.arrayContaining([
      { role: 'superadmin', nickname: 'Kiki', name: 'Kiki Contoh Lestari' },
      { role: 'pembina', nickname: 'Aurel', name: null },
    ]))
    // Tugas contoh hanya untuk akun yang punya data pembina, dan tidak ada jadwal Desember.
    const { rows: entries } = await t.db.query<{ day: string }>('select distinct day::text from public.roster_entries')
    expect(entries).toEqual(arcadia ? [] : [{ day: '2027-01-03' }])
    await expect(seedAroundExport(t.db, __BRANCH__, { pembina: 'Tidak Ada' })).rejects.toThrow('Pembina untuk akun pembina')
  })
})

const HELPERS: OldHelper[] = [
  { name: 'Kiki Contoh Lestari', nickname: 'Kiki', birthDate: '1999-04-17', teams: arcadia ? [] : ['Pasukan 1', 'English Service'], standing: 'asisten', kom: 'KOM 100', baptized: true, cool: 'Belum' },
  { name: 'Tono', teams: [] },
]
const helpers = async () => (await t.db.query<{ name: string }>('select name from public.helpers order by name')).rows.map((row) => row.name)

describe('Pembina', () => {
  it('PD-14 pembina.json ikut dipindahkan, dan yang belum lengkap masuk laporan', async () => {
    const old = { ...sample(), helpers: HELPERS }
    await move(old)
    const { rows: saved } = await t.db.query('select h.name, h.nickname, h.birth_date::text as birth, h.teams, h.active, h.standing, f.kom, f.baptized, f.cool from public.helpers h left join public.helper_faith f on f.helper_id = h.id order by h.name')
    expect(saved).toEqual([
      { name: 'Kiki Contoh Lestari', nickname: 'Kiki', birth: '1999-04-17', teams: HELPERS[0]!.teams, active: true, standing: 'asisten', kom: 'KOM 100', baptized: true, cool: 'Belum' },
      { name: 'Tono', nickname: null, birth: null, teams: [], active: true, standing: null, kom: null, baptized: null, cool: null },
    ])
    expect((await compare(db, old)).find((check) => check.label === 'Pembina')).toEqual({ label: 'Pembina', old: 2, new: 2, different: 0 })
    expect(rows(old, 'Pembina belum lengkap')).toEqual([['Tono', null, null]])
  })
  it('PD-14 pembina yang sudah ada hanya dilengkapi, tidak ditimpa', async () => {
    await t.db.query("insert into public.helpers (name, mobile, birth_date) values ('kiki contoh lestari', '081200002222', '1999-05-01')")
    const old = { ...sample(), helpers: HELPERS }
    await move(old)
    const { rows: saved } = await t.db.query("select name, mobile, birth_date::text as birth, teams from public.helpers where name ilike 'kiki%'")
    expect(saved).toEqual([{ name: 'kiki contoh lestari', mobile: '081200002222', birth: '1999-05-01', teams: HELPERS[0]!.teams }])
    expect((await compare(db, old)).find((check) => check.label === 'Pembina')!.different).toBe(1)
  })
  it('PD-14 pasukan yang tidak ada di format jadwal menghentikan pemindahan', async () => {
    await expect(move({ ...sample(), helpers: [{ name: 'Tono', teams: ['Pasukan 99'] }] })).rejects.toThrow('Pasukan "Pasukan 99"')
  })
})

const titles = (old: OldData) => convert(old).findings.map((finding) => finding.title)
const rows = (old: OldData, title: string) => convert(old).findings.find((finding) => finding.title === title)?.rows ?? []

describe('Absen', () => {
  it('PD-1 catatan di data anak dan di kegiatan digabung, dan yang dipulihkan dilaporkan', async () => {
    const old = sample()
    old.services['S-3']!.attendance.push({ kidId: ANDI, ...at('2026-09-06', '10:20:00') })
    await move(old)
    expect(await attendance()).toEqual([
      'S-1 AAAA-0001 2026-05-03 10:01:00 Manual',
      'S-1 BBBB-0002 2026-05-03 10:04:00 Manual',
      'S-2 AAAA-0001 2026-05-10 18:00:00 Manual',
      'S-3 AAAA-0001 2026-09-06 10:20:00 Manual',
      'S-3 BBBB-0002 2026-09-06 10:10:00 Manual',
    ])
    expect(rows(old, 'Absen dipulihkan')).toEqual([['2026-09-06', 'Ibadah Pagi', '10:00', BUDI, 'Budi Contoh', '10:10:00', 'Manual']])
    expect(rows(old, 'Absen hanya di kegiatan')).toEqual([['2026-09-06', 'Ibadah Pagi', '10:00', ANDI, 'Angela Contoh', '10:20:00', 'Manual']])
  })
  it('PD-2 absen dobel menjadi satu dengan waktu paling awal', () => {
    expect(rows(sample(), 'Absen dobel')).toEqual([['2026-05-03', 'Ibadah Pagi', '10:00', BUDI, 'Budi Contoh', '10:04:00', '10:05:00', 2]])
  })
  it('absen milik anak atau kegiatan yang sudah tidak ada dilaporkan, tidak dipindahkan', async () => {
    const old = sample()
    old.services['S-1']!.attendance.push({ kidId: 'CCCC-0003', ...at('2026-05-03', '10:09:00') })
    old.kids[ANDI]!.attendance.push({ serviceId: 'S-9', ...at('2026-06-07', '10:00:00') })
    old.others.push({ serviceId: 'S-3', kidId: ANDI }, { serviceId: 'S-1', kidId: ANDI })
    await move(old)
    expect(await attendance()).toHaveLength(4)
    expect(rows(old, 'Absen tanpa pasangan').map((row) => row[3])).toEqual(['Kegiatannya sudah tidak ada', 'Anaknya sudah tidak ada'])
    expect(rows(old, 'Absen hanya di global')).toEqual([['S-3', ANDI]])
    expect((await compare(db, old)).every((check) => check.different === 0)).toBe(true)
  })
  it('waktu absen yang rusak memakai jam mulai kegiatannya', () => {
    const old = sample()
    old.kids[BUDI]!.attendance[1]!.timestamp = 'rusak'
    expect(convert(old).attendance.find((item) => item.legacy_id === 'S-3')!.attended_at).toBe('2026-09-06 10:00:00+07')
  })
})

describe('Data dobel yang sudah diputuskan', () => {
  const [DOBEL, LAIN] = ['CCCC-0003', 'DDDD-0004']
  /** Budi tercatat tiga kali. S-1 dihadiri dengan dua ID, S-2 hanya dengan ID dobelnya. */
  const doubled = () => {
    const old = sample()
    old.kids[BUDI] = { ...old.kids[BUDI]!, school: '' }
    old.kids[DOBEL] = kid('Budy Contoh Panjang', { school: 'SD Dobel', attendance: [{ serviceId: 'S-1', ...at('2026-05-03', '10:02:00') }] })
    old.kids[LAIN] = kid('Budi C.')
    old.services['S-1']!.attendance.push({ kidId: DOBEL, ...at('2026-05-03', '10:02:00') })
    old.services['S-2']!.attendance.push({ kidId: DOBEL, ...at('2026-05-10', '18:03:00', 'Scan QR') })
    old.others.push({ serviceId: 'S-2', kidId: DOBEL })
    return old
  }
  const merges = [{ keep: BUDI, remove: [DOBEL, LAIN, 'EEEE-0005'], fill: { name: 'Budi Contoh Panjang', school: 'SD Dobel' } }]

  it('PD-9 absennya pindah tanpa dihitung dobel, isiannya dilengkapi, dan ID yang digabung hilang', async () => {
    const old = mergeKids(doubled(), merges)
    await move(old)
    expect(await attendance()).toEqual([
      'S-1 AAAA-0001 2026-05-03 10:01:00 Manual', 'S-1 BBBB-0002 2026-05-03 10:02:00 Manual', 'S-2 AAAA-0001 2026-05-10 18:00:00 Manual', 'S-2 BBBB-0002 2026-05-10 18:03:00 Scan QR',
      'S-3 BBBB-0002 2026-09-06 10:10:00 Manual',
    ])
    const { rows: kids } = await t.db.query('select id, name, school, parent_name from public.kids order by id')
    expect(kids).toEqual([{ id: ANDI, name: 'Angela Contoh', school: 'SD Contoh', parent_name: 'Ibu Contoh' }, { id: BUDI, name: 'Budi Contoh Panjang', school: 'SD Dobel', parent_name: 'Ibu Contoh' }])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(rows(old, 'Data dobel digabung')).toEqual([[BUDI, 'Budi Contoh Panjang', DOBEL, 'Budy Contoh Panjang', 1, 1], [BUDI, 'Budi Contoh Panjang', LAIN, 'Budi C.', 0, 0]])
    expect(titles(old)).not.toContain('Absen hanya di global')
  })
  it('AN-7 dan PD-9 ID yang digabung tercatat, jadi tidak dipakai anak lain', async () => {
    await move(mergeKids(doubled(), merges))
    const { rows: log } = await t.db.query<{ r: string }>(`select action || ' ' || subject || ' ' || coalesce(detail ->> 'dihapus', '-') as r from public.audit_log where action in ('anak_digabung', 'anak_dihapus') order by 1`)
    expect(log.map((row) => row.r)).toEqual(['anak_digabung BBBB-0002 CCCC-0003', 'anak_digabung BBBB-0002 DDDD-0004', 'anak_dihapus CCCC-0003 -', 'anak_dihapus DDDD-0004 -'])
  })
  it('data asalnya tidak ikut berubah', () => {
    const old = doubled()
    mergeKids(old, merges)
    expect(old).toEqual(doubled())
  })
  it.skipIf(arcadia)('KR-9 kartu lama masuk riwayat anaknya, dan kartu yang berlaku tetap milik ID yang dipertahankan', async () => {
    const before = doubled()
    before.kids[BUDI]!.isPrinted = before.kids[DOBEL]!.isPrinted = before.kids[ANDI]!.isPrinted = true
    before.batches = [
      { number: 1, printedOn: '2026-05-10', kids: [{ id: BUDI }, { id: DOBEL }] },
      { number: 2, printedOn: '2026-09-13', kids: [{ id: ANDI }, { id: DOBEL, reason: 'rusak' }] },
    ]
    const old = mergeKids(before, merges)
    await move(old)
    const { rows: events } = await t.db.query<{ r: string }>(`select kid_id || ' ' || kind || ' ' || batch_number || ' ' || coalesce(old_kid_id, '-') as r from public.card_events order by id`)
    expect(events.map((row) => row.r)).toEqual(['BBBB-0002 dicetak 1 -', 'BBBB-0002 dicetak 1 CCCC-0003', 'AAAA-0001 dicetak 2 -', 'BBBB-0002 dicetak_ulang 2 CCCC-0003'])
    expect((await t.db.query(`select kid_id, number from private.current_cards() order by 1`)).rows).toEqual([{ kid_id: ANDI, number: 2 }, { kid_id: BUDI, number: 1 }])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(titles(old)).not.toContain('Batch dan status kartu')
  })
  it('menolak data yang kartunya sudah dicetak digabung ke data yang belum punya kartu', () => {
    const old = doubled()
    old.kids[DOBEL]!.isPrinted = true
    expect(() => mergeKids(old, merges)).toThrow('Pertahankan CCCC-0003')
  })
  it('menolak anak yang punya poin, tidak ada, atau tertulis dua kali', () => {
    const old = doubled()
    old.kids[DOBEL]!.points = { '2025-26': { kehadiran: 10, totalPoints: 10 } }
    expect(() => mergeKids(old, merges)).toThrow('punya poin')
    expect(() => mergeKids(doubled(), [{ keep: 'ZZZZ-9999', remove: [DOBEL] }])).toThrow('tidak ada di data')
    expect(() => mergeKids(doubled(), [{ keep: BUDI, remove: [DOBEL] }, { keep: DOBEL, remove: [LAIN] }])).toThrow('dua kali')
  })
})

describe('Penulisan yang sudah dirapikan', () => {
  const messy = () => {
    const old = sample()
    old.kids[BUDI] = { ...old.kids[BUDI]!, name: 'budi  contoh', parents: 'ibu contoh', address: 'jl contoh no 1', school: '-' }
    return old
  }
  const tidy: OldTidy = {
    [BUDI]: {
      name: { from: 'budi contoh', to: 'Budi Contoh' }, parents: { from: 'ibu contoh', to: 'Ibu Contoh' },
      address: { from: 'jl contoh no 1', to: 'Jalan Contoh No. 1' }, school: { from: '-', to: null },
    },
    'ZZZZ-9999': { name: { from: 'tidak ada', to: 'Tidak Ada' } },
  }

  it('PD-10 isiannya rapi, dan anak lain, nomor HP, tanggal lahir, serta absennya tetap', async () => {
    const old = tidyKids(messy(), tidy)
    await move(old)
    const { rows: kids } = await t.db.query('select id, name, parent_name, address, school, mobile, birth_date::text from public.kids order by id')
    const same = { mobile: '081200001111', birth_date: '2018-02-03' }
    expect(kids).toEqual([
      { id: ANDI, name: 'Angela Contoh', parent_name: 'Ibu Contoh', address: 'Jl. Contoh No. 1', school: 'SD Contoh', ...same },
      { id: BUDI, name: 'Budi Contoh', parent_name: 'Ibu Contoh', address: 'Jalan Contoh No. 1', school: null, ...same },
    ])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(await attendance()).toHaveLength(4)
    expect(rows(old, 'Penulisan dirapikan')).toContainEqual([BUDI, 'Alamat', 'jl contoh no 1', 'Jalan Contoh No. 1'])
    expect(titles(old)).not.toContain('Perapian dilewati')
  })
  it('isian yang sudah diubah orang setelah diperiksa tidak ditimpa', () => {
    const before = messy()
    before.kids[BUDI]!.address = 'Pindah Rumah'
    const old = tidyKids(before, tidy)
    expect(old.kids[BUDI]).toMatchObject({ name: 'Budi Contoh', address: 'Pindah Rumah' })
    expect(rows(old, 'Perapian dilewati')).toEqual([[BUDI, 'Alamat', 'Pindah Rumah', 'Jalan Contoh No. 1']])
  })
  it('data asalnya tidak ikut berubah, dan nama tidak boleh dikosongkan', () => {
    const old = messy()
    tidyKids(old, tidy)
    expect(old).toEqual(messy())
    expect(() => tidyKids(old, { [BUDI]: { name: { from: 'budi contoh', to: null } } })).toThrow('tidak boleh kosong')
  })
})

describe('Papi, Mami, dan Lainnya', () => {
  const split: OldParents = { [BUDI]: { from: 'Yuni (Ibu) / Bapak Contoh', papi: 'Bapak Contoh', mami: 'Yuni' }, 'ZZZZ-9999': { from: 'Tidak Ada', papi: 'Tidak Ada' } }
  const two = () => {
    const old = sample()
    old.kids[BUDI]!.parents = 'Yuni (Ibu) /  Bapak Contoh'
    return old
  }
  const saved = async () => (await t.db.query('select id, father_name, mother_name, guardian_name from public.kids order by id')).rows

  it('PD-11 yang sudah dipastikan dipisah, sisanya masuk Lainnya', async () => {
    const old = splitParents(two(), split)
    await move(old)
    expect(await saved()).toEqual([
      { id: ANDI, father_name: null, mother_name: null, guardian_name: 'Ibu Contoh' },
      { id: BUDI, father_name: 'Bapak Contoh', mother_name: 'Yuni', guardian_name: null },
    ])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(rows(old, 'Orang tua dipisah')).toEqual([[BUDI, 'Budi Contoh', 'Yuni (Ibu) / Bapak Contoh', 'Bapak Contoh', 'Yuni', null]])
    expect(rows(old, 'Orang tua di Lainnya')).toEqual([[ANDI, 'Angela Contoh', 'Ibu Contoh']])
    expect(two().kids[BUDI]).not.toHaveProperty('split')
  })
  it('isian yang sudah berubah tetap di Lainnya, dan nama yang hilang dari daftar menghentikan pemindahan', async () => {
    const old = two()
    old.kids[BUDI]!.parents = 'Nama Baru'
    await move(splitParents(old, split))
    expect((await saved())[1]).toEqual({ id: BUDI, father_name: null, mother_name: null, guardian_name: 'Nama Baru' })
    expect(() => splitParents(two(), { [BUDI]: { from: 'Yuni (Ibu) / Bapak Contoh', mami: 'Yuni' } })).toThrow('hilang atau berubah')
  })
})

describe('Anak yang sudah diputuskan dihapus', () => {
  const [CICI, DEDI] = ['CCCC-0003', 'DDDD-0004']
  const extra = () => {
    const old = sample()
    old.kids[CICI] = kid(' Cici  Contoh')
    old.kids[DEDI] = kid('Dedi Contoh')
    return old
  }
  const kept = (old: OldData, names: Record<string, string> = { [CICI]: 'Cici Contoh' }) => {
    const after = dropKids(old, names)
    return [Object.keys(after.kids).includes(CICI), after.dropped!.map((item) => item.kept)]
  }

  it('PD-12 anaknya hilang, anak dan absen lain tetap, dan ID-nya tidak dipakai lagi (AN-7)', async () => {
    const old = dropKids(extra(), { [CICI]: 'Cici Contoh', 'ZZZZ-9999': 'Tidak Ada' })
    await move(sample())
    const before = await attendance()
    await t.db.close()
    t = await openDatabase(__BRANCH__)
    await move(old)
    expect((await t.db.query('select id from public.kids order by id')).rows).toEqual([{ id: ANDI }, { id: BUDI }, { id: DEDI }])
    expect(await attendance()).toEqual(before)
    expect((await t.db.query(`select subject, detail from public.audit_log where action = 'anak_dihapus'`)).rows).toEqual([{ subject: CICI, detail: { nama: 'Cici Contoh' } }])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(rows(old, 'Anak dihapus')).toEqual([[CICI, 'Cici Contoh']])
    expect(titles(old)).not.toContain('Penghapusan dilewati')
    expect(extra().kids).toHaveProperty(CICI)
  })
  it('PD-12 anak hasil gabungan juga bisa dihapus, dan catatan gabungannya tetap ada', async () => {
    const old = dropKids(mergeKids(extra(), [{ keep: CICI, remove: [DEDI] }]), { [CICI]: 'Cici Contoh' })
    await move(old)
    expect((await t.db.query('select id from public.kids order by id')).rows).toEqual([{ id: ANDI }, { id: BUDI }])
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
    expect(rows(old, 'Data dobel digabung')).toEqual([[CICI, 'Cici Contoh', DEDI, 'Dedi Contoh', 0, 0]])
    expect((await t.db.query(`select subject from public.audit_log where action = 'anak_dihapus' order by 1`)).rows).toEqual([{ subject: CICI }, { subject: DEDI }])
  })
  it('PD-12 yang pernah hadir tidak terhapus, di mana pun absennya tercatat', () => {
    const inKid = extra()
    inKid.kids[CICI]!.attendance = [{ serviceId: 'S-1', ...at('2026-05-03', '10:01:00') }]
    const inService = extra()
    inService.services['S-3']!.attendance = [{ kidId: CICI, ...at('2026-09-06', '10:01:00') }]
    const inOthers = extra()
    inOthers.others = [{ serviceId: 'S-3', kidId: CICI }]
    for (const old of [inKid, inService, inOthers]) expect(kept(old)).toEqual([true, ['Sudah pernah hadir']])
    expect(rows(dropKids(inKid, { [CICI]: 'Cici Contoh' }), 'Penghapusan dilewati')).toEqual([[CICI, 'Cici Contoh', 'Sudah pernah hadir']])
  })
  it('PD-12 yang kartunya sudah dicetak, punya poin, atau namanya sudah berbeda tidak terhapus', () => {
    const printed = extra()
    printed.kids[CICI]!.isPrinted = true
    const inBatch = extra()
    inBatch.batches = [{ number: 1, printedOn: '2026-05-10', kids: [{ id: CICI }] }]
    const points = extra()
    points.kids[CICI]!.points = { '2025-26': { kehadiran: 10, totalPoints: 10 } }
    expect(kept(printed)).toEqual([true, ['Kartunya sudah dicetak']])
    expect(kept(inBatch)).toEqual([true, ['Kartunya sudah dicetak']])
    expect(kept(points)).toEqual([true, ['Sudah punya poin']])
    expect(kept(extra(), { [CICI]: 'Nama Lain' })).toEqual([true, ['Namanya sudah berbeda dari yang diperiksa']])
    expect(kept(extra())).toEqual([false, [null]])
  })
})

describe.skipIf(arcadia)('Batch kartu dari Google Sheets', () => {
  const printed = () => {
    const old = sample()
    old.kids[ANDI]!.isPrinted = old.kids[ANDI]!.isDelivered = old.kids[BUDI]!.isPrinted = true
    old.batches = [
      { number: 1, printedOn: '2026-05-10', kids: [{ id: ANDI }, { id: BUDI }] },
      { number: 2, printedOn: '2026-09-13', kids: [{ id: BUDI, reason: 'hilang' }] },
    ]
    return old
  }
  it('KR-3 dan KR-9 batch, isinya, dan riwayat kartu ikut pindah, dan batch berikutnya melanjutkan nomornya', async () => {
    const old = printed()
    await move(old)
    const { rows: found } = await t.db.query<{ r: string }>(
      `select number || ' ' || (printed_at at time zone 'Asia/Jakarta')::date || ' ' || p.kid_id || ' ' || coalesce(p.reason, '-') as r from public.card_batches b join public.card_prints p on p.batch_id = b.id order by 1`,
    )
    expect(found.map((row) => row.r)).toEqual(['1 2026-05-10 AAAA-0001 -', '1 2026-05-10 BBBB-0002 -', '2 2026-09-13 BBBB-0002 hilang'])
    const { rows: events } = await t.db.query<{ r: string }>(`select kid_id || ' ' || kind || ' ' || batch_number || ' ' || coalesce(actor::text, 'tanpa petugas') as r from public.card_events order by id`)
    expect(events.map((row) => row.r)).toEqual(['AAAA-0001 dicetak 1 tanpa petugas', 'BBBB-0002 dicetak 1 tanpa petugas', 'BBBB-0002 dicetak_ulang 2 tanpa petugas'])
    expect((await t.db.query<{ n: number }>('select private.next_batch_number() as n')).rows[0]!.n).toBe(3)
    expect((await compare(db, old)).filter((check) => check.different > 0)).toEqual([])
  })
  it('status kartu yang tidak cocok dengan daftar batch dilaporkan', () => {
    const old = printed()
    old.kids[BUDI]!.isPrinted = false
    expect(rows(old, 'Batch dan status kartu')).toEqual([[BUDI, 'Budi Contoh', 'Ada di batch, tetapi belum tercatat dicetak']])
    old.kids[BUDI]!.isPrinted = true
    old.batches = [{ number: 1, printedOn: '2026-05-10', kids: [{ id: ANDI }] }]
    expect(rows(old, 'Batch dan status kartu')).toEqual([[BUDI, 'Budi Contoh', 'Sudah dicetak, tetapi tidak ada di batch mana pun']])
  })
  it.each([
    ['nomor yang melompat', (old: OldData) => (old.batches![1]!.number = 3), 'berurutan'],
    ['tanggal yang mundur', (old: OldData) => (old.batches![1]!.printedOn = '2026-05-09'), 'tanggal cetaknya salah'],
    ['anak yang tidak dikenal', (old: OldData) => (old.batches![0]!.kids[0]!.id = 'CCCC-0003'), 'tidak ada di data'],
    ['anak yang tertulis dua kali', (old: OldData) => (old.batches![0]!.kids[1]!.id = ANDI), 'dua kali'],
  ])('menolak %s', (_, damage, message) => {
    const old = printed()
    damage(old)
    expect(() => convert(old)).toThrow(message)
  })
})

describe('Anak', () => {
  it('data diri pindah, spasi ganda dirapikan, dan kolom kosong menjadi null', async () => {
    const old = sample()
    old.kids[BUDI] = kid('Budi Contoh', { address: '', school: null, parents: ' ', birthDate: '', mobile: '' })
    await move(old)
    const { rows: kids } = await t.db.query(`select id, name, birth_date::text, address, mobile, parent_name, school, group_name, to_char(created_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') as created from public.kids order by id`)
    expect(kids).toEqual([
      { id: ANDI, name: 'Angela Contoh', birth_date: '2018-02-03', address: 'Jl. Contoh No. 1', mobile: '081200001111', parent_name: 'Ibu Contoh', school: 'SD Contoh', group_name: arcadia ? 'Love' : null, created: '2026-05-01 09:00' },
      { id: BUDI, name: 'Budi Contoh', birth_date: null, address: null, mobile: null, parent_name: null, school: null, group_name: arcadia ? 'Love' : null, created: '2026-05-01 09:00' },
    ])
  })
  it.each([
    ['0812-3456-7890', '081234567890', []],
    ['+62 812 3456 7890', '6281234567890', []],
    ['081200001111 / 081200002222', '081200001111', ['081200002222']],
    ['', null, []],
    ['belum ada', null, ['belumada']],
  ])('PD-4 nomor HP "%s"', (value, kept, rest) => expect(phoneOf(value)).toEqual({ kept, rest }))
  it('PD-4 nomor kedua dan nomor yang panjangnya tidak wajar dilaporkan', () => {
    const old = sample()
    old.kids[ANDI]!.mobile = '081200001111 / 081200002222'
    old.kids[BUDI]!.mobile = '08'
    expect(rows(old, 'Nomor HP perlu dicek').map((row) => [row[0], row[2], row[3]])).toEqual([
      [ANDI, '081200001111 / 081200002222', '081200001111'],
      [BUDI, '08', '08'],
    ])
  })
  it('PD-5 kelas lama hanya ditulis di daftar anak tanpa tanggal lahir', () => {
    const old = sample()
    old.kids[BUDI]!.birthDate = null
    expect(rows(old, 'Tanggal lahir kosong')).toEqual([[BUDI, 'Budi Contoh', '2 SD', 'Ibu Contoh', '081200001111', 2]])
  })
  it('AN-5 tanggal lahir yang tidak masuk akal dikosongkan, umur 16 ke atas hanya ditandai', () => {
    const old = sample()
    old.kids[ANDI]!.birthDate = '2027-01-01'
    old.kids[BUDI]!.birthDate = '2010-12-24'
    const { kids } = convert(old)
    expect(kids.map((item) => item.birth_date)).toEqual([null, '2010-12-24'])
    expect(rows(old, 'Tanggal lahir perlu dicek').map((row) => [row[0], row[3]])).toEqual([[ANDI, null], [BUDI, 16]])
    old.kids[BUDI]!.birthDate = '2010-12-25'
    expect(rows(old, 'Tanggal lahir perlu dicek')).toHaveLength(1)
  })
  it('PD-6 tanggal daftar yang kosong memakai tanggal pertama kali hadir', () => {
    const old = sample()
    old.kids[BUDI]!.createdAt = undefined
    expect(convert(old).kids.find((item) => item.id === BUDI)!.created_at).toBe('2026-05-03 00:00:00+07')
  })
  it('PD-7 nama yang mirip hanya dilaporkan kalau tanggal lahir atau nomor HP-nya sama', () => {
    const old = sample()
    old.kids['CCCC-0003'] = kid('Budy Contoh', { mobile: '081299999999' })
    old.kids['DDDD-0004'] = kid('Budi Contho', { mobile: '081277777777', birthDate: '2015-01-01' })
    expect(rows(old, 'Mungkin dobel').map((row) => [row[1], row[6]])).toEqual([['Budi Contoh', 'Budy Contoh']])
    expect(convert(old).kids).toHaveLength(4)
  })
  it.runIf(arcadia)('AN-2 grup yang kosong dilaporkan', () => {
    const old = sample()
    old.kids[BUDI]!.groupClass = ''
    expect(rows(old, 'Tanpa grup')).toEqual([[BUDI, 'Budi Contoh', null, 2]])
  })
  it.skipIf(arcadia)('KR-2 status kartu pindah, dan yang diambil sebelum dicetak dibetulkan', async () => {
    const old = sample()
    Object.assign(old.kids[ANDI]!, { isPrinted: true, isDelivered: true })
    Object.assign(old.kids[BUDI]!, { isPrinted: false, isDelivered: true })
    await move(old)
    expect((await t.db.query('select card_printed, card_delivered from public.kids order by id')).rows).toEqual([
      { card_printed: true, card_delivered: true }, { card_printed: false, card_delivered: false },
    ])
    expect(rows(old, 'Kartu belum dicetak')).toEqual([[BUDI, 'Budi Contoh']])
  })
})

describe('Kegiatan', () => {
  it('PD-7 kegiatan tanpa absen tetap pindah dan dilaporkan', async () => {
    const old = sample()
    old.kids[BUDI]!.attendance.pop()
    await move(old)
    expect((await t.db.query('select legacy_id, name, period from public.services order by legacy_id')).rows).toEqual([
      { legacy_id: 'S-1', name: 'Ibadah Pagi', period: arcadia ? '2025-26' : null },
      { legacy_id: 'S-2', name: 'Menara Doa', period: arcadia ? '2025-26' : null },
      { legacy_id: 'S-3', name: 'Ibadah Pagi', period: arcadia ? '2026-27' : null },
    ])
    expect(rows(old, 'Kegiatan perlu dicek').map((row) => row[4])).toEqual(['Tidak ada yang hadir'])
  })
  it('KG-10 kegiatan kembar menghentikan pemindahan', () => {
    const old = sample()
    old.services['S-4'] = service('ibadah pagi', '2026-09-06', '10:00', '2026-27')
    expect(() => convert(old)).toThrow('KG-10')
  })
  it.runIf(arcadia)('periode yang tidak dikenal menghentikan pemindahan', () => {
    const old = sample()
    old.services['S-3']!.period = '2026'
    expect(() => convert(old)).toThrow('periode "2026" tidak dikenal')
  })
  it.skipIf(arcadia)('KG-3 jam yang berbeda dari biasanya dilaporkan', () => {
    const old = sample()
    old.services['S-3'] = service('Ibadah Reguler IV', '2026-09-06', '13:00', '')
    expect(rows(old, 'Kegiatan perlu dicek').map((row) => row[4])).toEqual(['Biasanya jam 13.30'])
  })
  it.skipIf(arcadia)('PD-8 Reguler V yang salah tercatat 17.00 pindah sebagai 16.30, yang lain tetap', async () => {
    const old = sample()
    const add = (id: string, name: string, date: string, time: string) => (old.services[id] = service(name, date, time, ''))
    add('V-1', 'Ibadah Pencurahan Roh Kudus Reguler V', '2026-05-24', '17:00')
    add('V-2', 'Ibadah Reguler V', '2026-06-14', '17:00')
    add('V-3', 'Ibadah Reguler V', '2026-05-17', '17:00')
    add('V-4', 'Ibadah Reguler V', '2026-10-11', '17:00')
    add('V-5', 'Ibadah Reguler V', '2026-10-11', '16:30')
    add('V-6', 'Ibadah Reguler IV', '2026-06-14', '17:00')
    await move(old)
    expect((await t.db.query("select legacy_id, to_char(start_time, 'HH24:MI') as time from public.services where legacy_id like 'V-%' order by 1")).rows).toEqual([
      { legacy_id: 'V-1', time: '16:30' }, { legacy_id: 'V-2', time: '16:30' }, { legacy_id: 'V-3', time: '17:00' },
      { legacy_id: 'V-4', time: '17:00' }, { legacy_id: 'V-5', time: '16:30' }, { legacy_id: 'V-6', time: '17:00' },
    ])
    expect(rows(old, 'Jam kegiatan dibetulkan').map((row) => row.slice(0, 4))).toEqual([
      ['2026-05-24', 'Ibadah Pencurahan Roh Kudus Reguler V', '17:00', '16:30'], ['2026-06-14', 'Ibadah Reguler V', '17:00', '16:30'],
    ])
    expect((await compare(db, old)).find((check) => check.label === 'Kegiatan')!.different).toBe(2)
  })
  it.skipIf(arcadia).each([
    ['2026-05-30', '17:00', []],
    ['2026-05-30', '16:30', ['Biasanya jam 17.00']],
    ['2026-05-31', '16:30', []],
    ['2026-05-31', '17:00', ['Biasanya jam 16.30']],
  ])('KG-3 Reguler V pindah dari 17.00 ke 16.30 mulai 31 Mei 2026: %s jam %s', (date, time, doubts) => {
    const old = sample()
    old.services['S-3'] = service('Ibadah Reguler V', date, time, '')
    expect(rows(old, 'Kegiatan perlu dicek').map((row) => row[4])).toEqual(doubts)
  })
})

describe.runIf(arcadia)('Poin dan periode', () => {
  const points: OldPoints = { kehadiran: 250, menaraDoa: 10, hafalan: 30, jiwaBaru: 0, aktivitas: 20, gemar: 300, gemarCategory: 'Rajin', totalPoints: 610 }
  it('PD-3 poin pindah apa adanya tanpa catatan di riwayat, dan yang bukan dari absen dilaporkan', async () => {
    const old = sample()
    old.kids[ANDI]!.points = { '2025-26': points }
    await move(old)
    expect(await t.points(ANDI)).toEqual({ kehadiran: 250, menara_doa: 10, hafalan: 30, jiwa_baru: 0, aktivitas: 20, gemar: 'Rajin', total: 610 })
    expect((await t.one<{ r: unknown[] }>('pembina', 'select public.point_history($1, $2) as r', [ANDI, '2025-26'])).r).toEqual([])
    expect(rows(old, 'Poin di luar absen').map((row) => row.slice(2))).toEqual([
      ['2025-26', 'Kehadiran', 240, 250], ['2025-26', 'Hafalan', 30, 30], ['2025-26', 'Aktivitas', 20, 20],
    ])
  })
  it.each([
    [{ gemar: 0 }, null],
    [{ gemar: 0, gemarCategory: 'Tidak pernah' }, 'Tidak pernah'],
    [{ gemar: 150 }, 'Kadang'],
  ])('PO-8 GEMAR %j', (value, expected) => {
    const old = sample()
    old.kids[ANDI]!.points = { '2026-27': { ...value, totalPoints: value.gemar } }
    expect(convert(old).points[0]!.gemar).toBe(expected)
  })
  it('PO-9 total lama yang tidak sama dengan jumlahnya dilaporkan', () => {
    const old = sample()
    old.kids[ANDI]!.points = { '2025-26': { ...points, totalPoints: 600 } }
    expect(rows(old, 'Total poin berbeda')).toEqual([[ANDI, 'Angela Contoh', '2025-26', 600, 610]])
  })
  it('PR-4 periode lama tertutup dan terkunci, periode terakhir yang aktif', async () => {
    await move(sample())
    expect((await t.db.query(`select name, is_active, to_char(closed_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS') as closed from public.periods order by name`)).rows).toEqual([
      { name: '2025-26', is_active: false, closed: '2026-09-04 20:00:05' }, { name: '2026-27', is_active: true, closed: null },
    ])
    await expect(t.as('superadmin', `delete from public.services where legacy_id = 'S-1'`)).rejects.toThrow('periode_terkunci')
  })
})

describe('Pengaman', () => {
  it('data yang bersih cocok semua', async () => {
    const old = sample()
    if (arcadia) old.kids[ANDI]!.points = { '2025-26': { kehadiran: 10, menaraDoa: 10, totalPoints: 20 } }
    await move(old)
    const checks = await compare(db, old)
    expect(checks.map((check) => [check.label, check.old === check.new, check.different])).toEqual(checks.map((check) => [check.label, true, 0]))
    expect(checks.find((check) => check.label.startsWith('Absen'))).toMatchObject({ old: 4, new: 4 })
  })
  it('salah satu isi yang berubah ketahuan walaupun jumlahnya sama', async () => {
    const old = sample()
    if (arcadia) old.kids[ANDI]!.points = { '2026-27': { kehadiran: 30, hafalan: 10, totalPoints: 40 } }
    await move(old)
    await t.db.exec(`
      update public.kids set name = 'Lain', guardian_name = 'Lain' where id = '${ANDI}';
      update public.services set start_time = '11:00' where legacy_id = 'S-3';
      update public.attendance a set kid_id = '${ANDI}' from public.services s where s.id = a.service_id and s.legacy_id = 'S-3';
      ${arcadia ? 'update public.kid_points set kehadiran = 20, hafalan = 20;' : 'update public.kids set card_printed = true;'}`)
    const wrong = (await compare(db, old)).filter((check) => check.different > 0)
    expect(wrong.map((check) => [check.label, check.different])).toEqual([
      ['Anak', 1], ['Kegiatan', 1], ['Absen, dobel dihitung satu', 2], ['Nama orang tua terisi', 1],
      arcadia ? ['Total poin 2026-27', 1] : ['Kartu sudah dicetak', 2],
    ])
  })
  it('database yang sudah berisi atau milik cabang lain ditolak', async () => {
    const old = sample()
    await move(old)
    await expect(move(old)).rejects.toThrow('sudah berisi')
    await expect(load(db, { ...old, branch: arcadia ? 'mdl' : 'arcadia' }, convert(old))).rejects.toThrow('milik cabang')
  })
  it('ekspor dari project lain ditolak, dan laporannya bisa dibuat', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bkr-'))
    try {
      const folder = join(root, arcadia ? 'Arcadia' : 'Modernland')
      await mkdir(folder)
      const old = sample()
      const write = (project: string) =>
        Promise.all(Object.entries({
          kids: old.kids, services: old.services, 'global-attendance': { x: { serviceId: 'S-1', kidId: ANDI } },
          config: { arcadia: { activePeriod: '2026-27', allPeriods: ['2025-26', '2026-27'], updatedAt: '2026-09-04, 20:00:05' } },
        }).map(([name, data]) => writeFile(join(folder, `${name}.json`), JSON.stringify({ meta: { projectId: project, creationTime: 1798118580 }, data }))))
      await write(arcadia ? 'absensi-bkr-arcadia-prod' : 'absensi-bkr-modernland-p-f768c')
      expect(await readExport(root, __BRANCH__)).toEqual({ ...old, others: [{ serviceId: 'S-1', kidId: ANDI }] })
      await writeFile(join(folder, 'gabung-anak.json'), JSON.stringify({ merges: [{ keep: BUDI, remove: [ANDI] }] }))
      expect(Object.keys((await readExport(root, __BRANCH__)).kids)).toEqual([BUDI])
      // Yang dicocokkan isian setelah digabung.
      await writeFile(join(folder, 'gabung-anak.json'), JSON.stringify({ merges: [{ keep: BUDI, remove: [ANDI], fill: { school: 'sd gabungan' } }] }))
      await writeFile(join(folder, 'rapikan-anak.json'), JSON.stringify({ kids: { [BUDI]: { school: { from: 'sd gabungan', to: 'SD Gabungan' } } } }))
      expect((await readExport(root, __BRANCH__)).kids[BUDI]!.school).toBe('SD Gabungan')
      await writeFile(join(folder, 'orang-tua.json'), JSON.stringify({ kids: { [BUDI]: { from: 'Ibu Contoh', mami: 'Ibu Contoh' } } }))
      expect((await readExport(root, __BRANCH__)).kids[BUDI]!.split).toEqual({ father_name: null, mother_name: 'Ibu Contoh', guardian_name: null })
      await rm(join(folder, 'orang-tua.json'))
      // Yang dicocokkan nama setelah dirapikan.
      await writeFile(join(folder, 'rapikan-anak.json'), JSON.stringify({ kids: { [BUDI]: { name: { from: 'Budi Contoh', to: 'Budi Rapi' } } } }))
      await writeFile(join(folder, 'hapus-anak.json'), JSON.stringify({ kids: { [BUDI]: 'Budi Rapi' } }))
      expect((await readExport(root, __BRANCH__)).dropped).toEqual([{ id: BUDI, name: 'Budi Rapi', kept: 'Sudah pernah hadir' }])
      await rm(join(folder, 'hapus-anak.json'))
      await writeFile(join(folder, 'kehadiran-tidak-lengkap.json'), JSON.stringify({ services: { 'S-1': '2026-01-01 09:00 Contoh' } }))
      expect((await readExport(root, __BRANCH__)).incomplete).toEqual({ 'S-1': '2026-01-01 09:00 Contoh' })
      await rm(join(folder, 'kehadiran-tidak-lengkap.json'))
      await writeFile(join(folder, 'pembina.json'), JSON.stringify({ localAccounts: { superadmin: 'Tono' }, helpers: [{ name: 'Tono' }] }))
      expect(await readExport(root, __BRANCH__)).toMatchObject({ helpers: [{ name: 'Tono' }], localAccounts: { superadmin: 'Tono' } })
      await rm(join(folder, 'pembina.json'))
      await rm(join(folder, 'gabung-anak.json'))
      await rm(join(folder, 'rapikan-anak.json'))
      await move(old)
      await writeReport(join(root, 'laporan.xlsx'), old, await compare(db, old), convert(old).findings)
      expect((await readFile(join(root, 'laporan.xlsx'))).subarray(0, 2).toString()).toBe('PK')
      await write('absensi-bkr-dev')
      await expect(readExport(root, __BRANCH__)).rejects.toThrow('berasal dari project absensi-bkr-dev')
    } finally {
      await rm(root, { recursive: true })
    }
  })
  it('data contoh yang bersih tidak menghasilkan daftar selain yang memang ada', () => {
    expect(titles(sample())).toEqual(['Absen dipulihkan', 'Absen dobel', 'Orang tua di Lainnya'])
  })
})
