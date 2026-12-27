// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { convert, phoneOf } from '../import/convert'
import { compare, load } from '../import/load'
import { readExport, type OldAttendance, type OldData, type OldKid, type OldPoints, type OldService } from '../import/read'
import { writeReport } from '../import/report'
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
      update public.kids set name = 'Lain', parent_name = 'Lain' where id = '${ANDI}';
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
    expect(titles(sample())).toEqual(['Absen dipulihkan', 'Absen dobel'])
  })
})
