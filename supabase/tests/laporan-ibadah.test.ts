// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import accounts from '../local/accounts.json' with { type: 'json' }
import { openDatabase, type TestDatabase, type Who } from './harness'

type Person = { id: string | null; name: string }
interface Content {
  classes: { name: string; kids: number | null; lesson: string; activity: string }[]
  tasks: { section: string; name: string; note: string | null; planned: Person[]; served: Person[] }[]
  hall: number | null
  companions: number | null
  receiver: string
  remarks: string
}
interface Report {
  status: string
  role: string | null
  version: number
  content: Content | null
  offering: number | null
  offering_filled: boolean
  note: string | null
  signer: { name: string; post: string; strokes?: string } | null
  events: { action: string; note: string | null; by: string }[]
  signature: string | null
  team: { name: string; post: string; reached: boolean }[]
}
interface Notice {
  id: number
  kind: string
  data: { type: string; name: string; by: string | null; note: string | null }
  devices: { endpoint: string }[]
}

const SUNDAY = '2027-01-03'
const STROKES = 'M10 20L40 60L90 30M120 40L160 80'
let t: TestDatabase
let ids: { kiki: string; sari: string; tono: string; lina: string }
let first: string

const clock = (at: string) =>
  t.db.exec(`create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select timestamptz '${at}+07' $$`)
const helper = async (name: string, account?: string) => {
  const { rows } = await t.db.query<{ id: string }>('insert into public.helpers (name) values ($1) returning id', [name])
  if (account) await t.db.query('update public.profiles set helper_id = $1 where user_id = $2', [rows[0]!.id, account])
  return rows[0]!.id
}
const service = async (name: string, time: string, day = SUNDAY) =>
  (await t.db.query<{ id: string }>('insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id', [name, day, time])).rows[0]!.id
const assign = async (block: string, task: string, helpers: string[], others: string[] = []) => {
  const { rows } = await t.db.query<{ id: string }>(
    'select r.id from public.roster_rows r join public.roster_blocks b on b.id = r.block_id where b.name = $1 and r.name = $2', [block, task])
  await t.as('superadmin', 'select public.set_roster_cell($1, $2, $3, $4)', [rows[0]!.id, SUNDAY, helpers, others])
}
const publish = () => t.as('superadmin', "select public.publish_roster('2027-01')")
const posts = (name: string, koordinator: string[], wakil: string[] = [], penggerak: string[] = [], who: Who = 'superadmin') =>
  t.as(who, 'select public.set_report_posts($1, $2, $3, $4)', [name, koordinator, wakil, penggerak])
const read = async (who: Who, id = first) => (await t.one<{ r: Report }>(who, 'select public.service_report($1) as r', [id])).r
const save = async (who: Who, version: number, content: unknown, offering: number | null = null, id = first) =>
  (await t.one<{ r: number }>(who, 'select public.save_service_report($1, $2, $3, $4) as r', [id, version, JSON.stringify(content), offering])).r
const submit = (who: Who, version: number, id = first) => t.as(who, 'select public.submit_service_report($1, $2)', [id, version])
const sign = (who: Who, version: number, strokes: string | null = STROKES) => t.as(who, 'select public.sign_service_report($1, $2, $3)', [first, version, strokes])
const adjust = (who: Who, version: number, note: string | null) => t.as(who, 'select public.adjust_service_report($1, $2, $3)', [first, version, note])
const rows = async (who: Who) => (await t.one<{ r: { name: string; status: string; late: boolean; numbers: Record<string, unknown> | null }[] }>(who, "select public.service_report_rows('2027') as r")).r
const alerts = async (who: Who) => (await t.one<{ r: { name: string; status: string }[] }>(who, 'select public.report_alerts() as r')).r.map((item) => `${item.name}: ${item.status}`)
const take = async () => {
  const notices = (await t.db.query<{ r: Notice[] }>('select public.take_notices() as r')).rows[0]!.r
  await t.db.query("select public.finish_notices($1, '{}')", [notices.map((notice) => notice.id)])
  return notices.filter((notice) => notice.kind === 'laporan').map((notice) => `${notice.data.type} ke ${notice.devices[0]!.endpoint.split('/').at(-1)}`)
}
const register = (who: Who) => t.as(who, "select public.save_push_device($1, 'kunci', 'rahasia', false, 'Chrome')", [`https://fcm.googleapis.com/fcm/send/${who}`])

/** Isian lengkap: 12 + 20 anak, dengan satu penghitung persembahan. */
async function filled(who: Who = 'pembina', id = first) {
  const { content } = await read(who, id)
  return {
    ...content!,
    classes: content!.classes.map((item, i) => ({ ...item, kids: [12, 20][i] ?? 0, lesson: 'Daniel di gua singa' })),
    tasks: content!.tasks.map((task) => (task.name === 'Hitung Persembahan' ? { ...task, served: [{ id: ids.tono, name: 'x' }] } : task)),
    companions: 5,
    hall: 7,
  }
}
/** Pembina (koordinator) mengisi, mengirim, lalu menandatangani. */
async function signed() {
  const version = await save('pembina', 0, await filled(), 1_250_000)
  await submit('pembina', version)
  await sign('pembina', version)
  return version
}

describe.runIf(__BRANCH__ === 'mdl')('Laporan ibadah', () => {
  beforeEach(async () => {
    t = await openDatabase('mdl')
    await clock('2026-12-28 10:00')
    await t.db.exec("update public.app_settings set reports_from = '2027-01-01'")
    await t.db.query(
      `insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address, approved_at, welcomed_at)
       values ($1, 'pembina', 'aktif', 'Lina Contoh', 'Lina', '1995-03-14', 'Jl. Contoh', now(), now())`, [accounts.baru.id])
    ids = {
      kiki: await helper('Kiki Contoh', accounts.pembina.id), sari: await helper('Sari Contoh', accounts.superadmin.id),
      tono: await helper('Tono Contoh'), lina: await helper('Lina Contoh', accounts.baru.id),
    }
    await posts('Ibadah Reguler I', [ids.kiki])
    first = await service('Ibadah Reguler I', '07:30')
    await assign('Ibadah Reguler I', 'WL 1', [ids.tono], ['Kak Tamu'])
    await assign('Ibadah Reguler I', 'Kelas Kecil', [ids.lina])
    await publish()
    await clock(`${SUNDAY} 09:00`)
  })

  it('LI-1 sampai LI-3: isian awal mengikuti jadwal, dengan kelas ibadah itu', async () => {
    const { status, version, content } = await read('pembina')
    expect([status, version]).toEqual(['belum', 0])
    expect(content!.classes.map((item) => item.name)).toEqual(['Kelas Kecil', 'Kelas Besar'])
    expect(content!.tasks.find((task) => task.name === 'WL 1')).toMatchObject({
      planned: [{ id: ids.tono, name: 'Tono Contoh' }, { id: null, name: 'Kak Tamu' }], served: [{ id: ids.tono }, { id: null, name: 'Kak Tamu' }],
    })
    expect(content!.tasks.find((task) => task.name === 'Doper')).toMatchObject({ planned: [], served: [] })
    const second = await service('Ibadah Reguler II', '09:30')
    expect((await read('superadmin', second)).content!.classes.map((item) => item.name)).toEqual(
      ['Kelas Batita', 'Kelas Balita (TK A dan TK B)', 'Kelas Pratama 1-2', 'Kelas Madya 3-4', 'Kelas Madya 5-6'])
    const last = await service('Ibadah Reguler VI', '18:30')
    const evening = (await read('superadmin', last)).content!
    expect(evening.classes.map((item) => item.name)).toEqual(['Semua Kelas'])
    expect(evening.tasks.filter((task) => task.section === 'Laporan').map((task) => task.name)).toEqual(['Hitung Persembahan', 'Pencatat Laporan'])
    // Kegiatan yang tidak ada di jadwal tetap bisa dilaporkan.
    const camp = await service('Ibadah Padang', '06:00')
    expect((await read('superadmin', camp)).content).toMatchObject({ classes: [], tasks: [{ name: 'Hitung Persembahan', served: [] }] })
  })

  it('LI-1: Menara Doa tidak punya laporan', async () => {
    const prayer = await service('Menara Doa Gabungan', '06:00')
    expect(await read('superadmin', prayer)).toBeNull()
    await expect(save('superadmin', 0, await filled(), 0, prayer)).rejects.toThrow('sudah_tidak_ada')
    await clock(`${SUNDAY} 12:00`)
    expect((await rows('superadmin')).map((row) => row.name)).toEqual(['Ibadah Reguler I'])
    expect(await alerts('superadmin')).toEqual(['Ibadah Reguler I: belum'])
    const { r } = await t.one<{ r: { service: { name: string } }[] }>('superadmin', 'select public.day_service_reports($1) as r', [SUNDAY])
    expect(r.map((report) => report.service.name)).toEqual(['Ibadah Reguler I'])
  })

  it('JD-11: nama di jadwal yang belum terbit tidak bocor lewat laporan', async () => {
    await t.db.exec('delete from public.roster_publications')
    const { content } = await read('pembina')
    expect(content!.classes).toHaveLength(2)
    expect(content!.tasks.flatMap((task) => task.planned)).toEqual([])
  })

  it('LI-7: yang mengisi hanya koordinator, wakil, Penggerak, Pencatat Laporan, dan superadmin', async () => {
    expect(await read('stranger')).toMatchObject({ role: null, content: null, events: [] })
    await expect(save('stranger', 0, await filled())).rejects.toThrow('bukan_petugas_laporan')
    await posts('Ibadah Reguler I', [ids.kiki], [], [ids.lina])
    expect((await read('stranger')).role).toBe('penggerak')
    await posts('Ibadah Reguler I', [ids.kiki], [ids.lina])
    expect((await read('stranger')).role).toBe('wakil')
    await posts('Ibadah Reguler I', [ids.kiki])
    await assign('Ibadah Reguler I', 'Pencatat Laporan', [ids.lina])
    expect((await read('stranger')).role).toBe('pencatat')
    const version = await save('stranger', 0, await filled(), 500_000)
    await submit('stranger', version)
    await expect(sign('stranger', version)).rejects.toThrow('bukan_petugas_laporan')
    await expect(t.as('anon', 'select public.service_report($1)', [first])).rejects.toThrow(/permission denied/)
    await expect(t.as('pembina', 'select * from public.service_reports')).rejects.toThrow(/permission denied/)
  })

  it('LI-7: yang menyimpan belakangan ditolak, bukan menimpa', async () => {
    const content = await filled()
    expect(await save('pembina', 0, content)).toBe(1)
    await expect(save('superadmin', 0, content)).rejects.toThrow('laporan_diubah')
    expect(await save('superadmin', 1, { ...content, remarks: 'Dari HP kedua' })).toBe(2)
    await expect(save('pembina', 1, content)).rejects.toThrow('laporan_diubah')
    expect((await read('pembina')).content!.remarks).toBe('Dari HP kedua')
  })

  it('isian yang tersimpan hanya kolom yang dikenal, dengan angka yang masuk akal', async () => {
    const content = await filled()
    await save('pembina', 0, { ...content, titipan: 'x', classes: [{ ...content.classes[0], name: '  Kelas Kecil ' }, { name: ' ', kids: 1 }] })
    const saved = (await read('pembina')).content!
    expect(saved).not.toHaveProperty('titipan')
    expect(saved.classes.map((item) => item.name)).toEqual(['Kelas Kecil'])
    // Nama pembina diambil dari datanya, bukan dari kiriman aplikasi.
    expect(saved.tasks.find((task) => task.name === 'Hitung Persembahan')!.served).toEqual([{ id: ids.tono, name: 'Tono Contoh' }])
    await expect(save('pembina', 1, { ...content, companions: -1 })).rejects.toThrow('isian_laporan_tidak_valid')
    await expect(save('pembina', 1, content, -5)).rejects.toThrow('isian_laporan_tidak_valid')
    await expect(save('pembina', 1, { ...content, remarks: 'x'.repeat(100_001) })).rejects.toThrow('isian_laporan_tidak_valid')
  })

  it('LI-6: laporan yang belum lengkap atau ibadahnya belum mulai tidak bisa dikirim', async () => {
    const content = await filled()
    let version = await save('pembina', 0, content)
    await expect(submit('pembina', version)).rejects.toThrow('laporan_belum_lengkap')
    version = await save('pembina', version, { ...content, classes: [{ ...content.classes[0], kids: null }] }, 0)
    await expect(submit('pembina', version)).rejects.toThrow('laporan_belum_lengkap')
    version = await save('pembina', version, { ...content, tasks: content.tasks.map((task) => ({ ...task, served: [] })) })
    await expect(submit('pembina', version)).rejects.toThrow('laporan_belum_lengkap')
    version = await save('pembina', version, content)
    await clock(`${SUNDAY} 07:29`)
    await expect(submit('pembina', version)).rejects.toThrow('ibadah_belum_mulai')
    await clock(`${SUNDAY} 07:30`)
    await submit('pembina', version)
    expect((await read('pembina')).status).toBe('menunggu')
  })

  it('LI-8: laporan yang masih perlu penyesuaian kembali ke pengisinya beserta alasannya', async () => {
    const version = await save('superadmin', 0, await filled(), 100_000)
    await submit('superadmin', version)
    await expect(save('pembina', version, await filled())).rejects.toThrow('laporan_diubah')
    await expect(adjust('pembina', version, ' ')).rejects.toThrow('alasan_belum_diisi')
    await adjust('pembina', version, 'Jumlah Kelas Besar tertukar')
    expect(await read('pembina')).toMatchObject({ status: 'penyesuaian', version: version + 1, note: 'Jumlah Kelas Besar tertukar' })
    // Tanda tangan untuk isi yang lama ditolak.
    await expect(sign('pembina', version)).rejects.toThrow('laporan_diubah')
    await submit('superadmin', version + 1)
    // Pengirimnya boleh menarik laporannya sendiri tanpa alasan.
    await adjust('superadmin', version + 1, null)
    expect((await read('pembina')).events.map((event) => event.action)).toEqual(['penyesuaian', 'dikirim', 'penyesuaian', 'dikirim'])
  })

  it('LI-9: koordinator dan wakil memegang hak superadmin selama menjabat, Penggerak tidak', async () => {
    const role = async (who: Who) => (await t.one<{ r: { role: string } }>(who, 'select public.my_account() as r')).r.role
    const erase = async (who: Who) => (await t.as(who, "delete from public.kids where name = 'Anak Contoh' returning id")).rows.length
    await t.addKid('Anak Contoh')
    await posts('Ibadah Reguler I', [ids.kiki], [], [ids.lina])
    expect([await role('pembina'), await role('stranger')]).toEqual(['superadmin', 'pembina'])
    await expect(t.as('stranger', 'select public.account_list()')).rejects.toThrow('khusus_superadmin')
    expect(await erase('stranger')).toBe(0)
    await posts('Ibadah Reguler I', [ids.kiki], [ids.lina], [], 'pembina')
    expect(await role('stranger')).toBe('superadmin')
    expect(await erase('stranger')).toBe(1)
    // Peran akunnya sendiri tidak berubah, jadi haknya hilang begitu jabatannya dicabut.
    const { r } = await t.one<{ r: { id: string; role: string }[] }>('stranger', 'select public.account_list() as r')
    expect(r.find((account) => account.id === accounts.baru.id)!.role).toBe('pembina')
    await posts('Ibadah Reguler I', [ids.kiki])
    expect(await role('stranger')).toBe('pembina')
    // Akun yang dinonaktifkan tidak punya hak apa pun walaupun jabatannya belum dicabut.
    await t.as('superadmin', 'select public.set_account_open($1, false)', [accounts.pembina.id])
    await expect(t.as('pembina', 'select public.account_list()')).rejects.toThrow('khusus_superadmin')
  })

  it('AK-14: selalu ada superadmin yang tidak bergantung pada jabatannya', async () => {
    const demote = () => t.as('pembina', "select public.change_account($1, 'pembina', $2)", [accounts.superadmin.id, ids.sari])
    await expect(demote()).rejects.toThrow('superadmin_terakhir')
    await expect(t.as('pembina', 'select public.set_account_open($1, false)', [accounts.superadmin.id])).rejects.toThrow('superadmin_terakhir')
    await t.as('superadmin', "select public.change_account($1, 'superadmin', $2)", [accounts.baru.id, ids.lina])
    await demote()
    expect((await t.db.query("select 1 from public.profiles where role = 'superadmin'")).rows).toHaveLength(1)
  })

  it('LI-9: hanya superadmin yang menunjuk, dan satu kakak satu jabatan per ibadah', async () => {
    await expect(posts('Ibadah Reguler I', [ids.lina], [], [], 'stranger')).rejects.toThrow('khusus_superadmin')
    await expect(posts('Ibadah Reguler I', [ids.lina], [ids.lina])).rejects.toThrow('jabatan_dobel')
    await posts('Ibadah Reguler II', [ids.lina], [], [ids.kiki])
    const list = (await t.one<{ r: { services: string[]; posts: { service: string; post: string; name: string; reached: boolean }[] } }>('pembina', 'select public.report_post_list() as r')).r
    expect(list.services[0]).toBe('Ibadah Reguler I')
    expect(list.posts.map((item) => `${item.service} ${item.post} ${item.name} ${item.reached}`)).toEqual([
      'Ibadah Reguler I koordinator Kiki Contoh true', 'Ibadah Reguler II penggerak Kiki Contoh true', 'Ibadah Reguler II koordinator Lina Contoh true',
    ])
  })

  it('PB-7: pasukan setiap ibadah ikut dikirim, dan yang ditunjuk otomatis menjadi anggotanya', async () => {
    const teamsOf = async (id: string) => (await t.db.query<{ teams: string[] }>('select teams from public.helpers where id = $1', [id])).rows[0]!.teams
    await t.db.query("update public.helpers set teams = '{Pasukan 4}' where id = $1", [ids.lina])
    await posts('Ibadah Reguler II', [ids.lina], [], [ids.kiki])
    await posts('Ibadah Reguler II', [ids.lina], [], [ids.kiki])
    expect(await teamsOf(ids.lina)).toEqual(['Pasukan 4', 'Pasukan 2'])
    expect(await teamsOf(ids.kiki)).toContain('Pasukan 2')
    const { r } = await t.one<{ r: { teams: { name: string; service: string; time: string }[] } }>('pembina', 'select public.report_post_list() as r')
    expect(r.teams[0]).toEqual({ name: 'Pasukan 1', service: 'Ibadah Reguler I', time: '07:30' })
    expect(r.teams).toContainEqual({ name: 'Pasukan 6', service: 'Ibadah Reguler VI', time: '18:30' })
  })

  it('PB-7: status satu kakak diubah tanpa menyentuh pengurus lain di ibadah itu', async () => {
    const set = (value: Record<string, string | null>, who: Who = 'superadmin') => t.as(who, 'select public.set_helper_posts($1, $2)', [ids.lina, JSON.stringify(value)])
    const list = async () => (await t.db.query<{ line: string }>("select r.service_name || ' ' || r.post || ' ' || h.name as line from public.report_posts r join public.helpers h on h.id = r.helper_id order by 1")).rows.map((row) => row.line)
    await expect(set({ 'Ibadah Reguler I': 'wakil' }, 'stranger')).rejects.toThrow('khusus_superadmin')
    await expect(set({ 'Ibadah Reguler I': 'ketua' })).rejects.toThrow(/check constraint/)
    await set({ 'Ibadah Reguler I': 'wakil', 'Ibadah Reguler II': 'penggerak' })
    expect(await list()).toEqual(['Ibadah Reguler I koordinator Kiki Contoh', 'Ibadah Reguler I wakil Lina Contoh', 'Ibadah Reguler II penggerak Lina Contoh'])
    expect((await t.db.query<{ teams: string[] }>('select teams from public.helpers where id = $1', [ids.lina])).rows[0]!.teams).toEqual(expect.arrayContaining(['Pasukan 1', 'Pasukan 2']))
    await set({ 'Ibadah Reguler I': null })
    expect(await list()).toEqual(['Ibadah Reguler I koordinator Kiki Contoh', 'Ibadah Reguler II penggerak Lina Contoh'])
  })

  it('LI-10: tanda tangan digambar sekali, lalu dipakai lagi oleh pemiliknya saja', async () => {
    const version = await save('pembina', 0, await filled(), 100_000)
    await submit('pembina', version)
    await expect(sign('pembina', version, null)).rejects.toThrow('tanda_tangan_belum_ada')
    await expect(sign('pembina', version, '<script>')).rejects.toThrow(/check constraint/)
    await sign('pembina', version)
    expect((await read('pembina')).signer).toEqual({ name: 'Kiki Contoh', post: 'koordinator', strokes: STROKES })
    expect((await read('stranger')).signer).toEqual({ name: 'Kiki Contoh', post: 'koordinator' })
    expect((await read('pembina')).signature).toBe(STROKES)
    expect((await read('superadmin')).signature).toBeNull()
    await adjust('pembina', version, 'Salah tanggal')
    await submit('pembina', version + 1)
    await sign('pembina', version + 1, null)
    expect((await read('pembina')).status).toBe('ditandatangani')
  })

  it('LI-10: yang mengisi sendiri bisa langsung menandatangani', async () => {
    const content = await filled()
    let version = await save('pembina', 0, content)
    await expect(sign('pembina', version)).rejects.toThrow('laporan_belum_lengkap')
    version = await save('pembina', version, content, 50_000)
    await sign('pembina', version)
    const { rows: [kept] } = await t.db.query('select status, submitted_by, submitted_at = signed_at as together from public.service_reports')
    expect(kept).toEqual({ status: 'ditandatangani', submitted_by: accounts.pembina.id, together: true })
  })

  it('LI-11: yang sudah ditandatangani terkunci sampai dibuka lagi dengan alasan, dan isi lamanya tersimpan', async () => {
    await assign('Ibadah Reguler I', 'Pencatat Laporan', [ids.lina])
    const version = await signed()
    await expect(save('pembina', version, await filled())).rejects.toThrow('laporan_diubah')
    await expect(adjust('stranger', version, 'Coba')).rejects.toThrow('bukan_petugas_laporan')
    await expect(adjust('pembina', version, null)).rejects.toThrow('alasan_belum_diisi')
    await adjust('superadmin', version, 'Persembahan dihitung ulang')
    expect(await read('pembina')).toMatchObject({ status: 'penyesuaian', signer: null })
    const { rows: kept } = await t.db.query<{ action: string; offering: string }>('select action, offering::text from public.service_report_events order by id')
    expect(kept).toEqual(['dikirim', 'ditandatangani', 'penyesuaian'].map((action) => ({ action, offering: '1250000' })))
    expect((await t.db.query("select 1 from public.audit_log where action = 'laporan_ibadah_dibuka'")).rows).toHaveLength(1)
  })

  it('LI-12: koordinator dan wakilnya melihat jumlah persembahan', async () => {
    await posts('Ibadah Reguler I', [ids.kiki], [ids.lina])
    await save('pembina', 0, await filled(), 1_250_000)
    for (const who of ['pembina', 'stranger', 'superadmin'] as const) expect((await read(who)).offering).toBe(1_250_000)
    const { r } = await t.one<{ r: Report[] }>('pembina', 'select public.day_service_reports($1) as r', [SUNDAY])
    expect(r.map((report) => report.offering)).toEqual([1_250_000])
  })

  it('LI-12: Penggerak tidak melihat jumlah persembahan, dan tetap bisa menggantinya', async () => {
    await posts('Ibadah Reguler I', [], [], [ids.kiki])
    const version = await save('pembina', 0, await filled(), 1_250_000)
    expect(await read('pembina')).toMatchObject({ offering: null, offering_filled: true })
    expect(await read('superadmin')).toMatchObject({ offering: 1_250_000, offering_filled: true })
    await save('pembina', version, await filled())
    expect((await read('superadmin')).offering).toBe(1_250_000)
    await save('pembina', version + 1, await filled(), 900_000)
    expect((await read('superadmin')).offering).toBe(900_000)
    await submit('pembina', version + 2)
    await sign('pembina', version + 2)
    const day = async (who: Who) => (await t.one<{ r: Report[] }>(who, 'select public.day_service_reports($1) as r', [SUNDAY])).r.map((report) => report.offering)
    expect(await day('superadmin')).toEqual([900_000])
    await expect(day('pembina')).rejects.toThrow('khusus_superadmin')
    expect([(await rows('pembina'))[0]!.numbers!.offering, (await rows('superadmin'))[0]!.numbers!.offering]).toEqual([null, 900_000])
  })

  it('LI-14: laporan yang belum ditandatangani menggantung sejak absennya ditutup', async () => {
    await service('Ibadah Reguler II', '09:30')
    await service('Ibadah Reguler I', '07:30', '2026-12-27')
    expect(await alerts('pembina')).toEqual([])
    await clock(`${SUNDAY} 09:15`)
    expect(await alerts('pembina')).toEqual(['Ibadah Reguler I: belum'])
    expect(await alerts('stranger')).toEqual([])
    expect((await rows('stranger')).map((row) => [row.name, row.late])).toEqual([['Ibadah Reguler I', true]])
    await clock(`${SUNDAY} 12:00`)
    expect(await alerts('superadmin')).toEqual(['Ibadah Reguler I: belum', 'Ibadah Reguler II: belum'])
    // Koordinator hanya diingatkan soal ibadahnya sendiri, walaupun haknya superadmin.
    expect(await alerts('pembina')).toEqual(['Ibadah Reguler I: belum'])
    await signed()
    expect(await alerts('pembina')).toEqual([])
    expect(await alerts('superadmin')).toEqual(['Ibadah Reguler II: belum'])
  })

  it('LI-15: kegiatan yang laporannya sudah ditandatangani tidak bisa diubah atau dihapus', async () => {
    await signed()
    await expect(t.as('superadmin', 'delete from public.services where id = $1', [first])).rejects.toThrow('laporan_sudah_ditandatangani')
    await expect(t.as('superadmin', "update public.services set start_time = '08:00' where id = $1", [first])).rejects.toThrow('laporan_sudah_ditandatangani')
    const draft = await service('Ibadah Reguler II', '09:30')
    await save('superadmin', 0, await filled('superadmin', draft), null, draft)
    await t.as('superadmin', 'delete from public.services where id = $1', [draft])
    expect((await t.db.query('select 1 from public.service_reports')).rows).toHaveLength(1)
  })

  it('LI-16: Pencatat Laporan diingatkan sekali saat absen ditutup', async () => {
    await register('pembina')
    await register('stranger')
    await assign('Ibadah Reguler I', 'Pencatat Laporan', [ids.lina])
    await t.db.exec('select private.notice_tick()')
    expect(await take()).toEqual([])
    await clock(`${SUNDAY} 09:15`)
    await t.db.exec('select private.notice_tick(); select private.notice_tick()')
    expect(await take()).toEqual(['belum ke stranger'])
    // Tidak ada yang dijadwalkan: yang diingatkan koordinatornya.
    await service('Ibadah Reguler II', '09:30')
    await posts('Ibadah Reguler II', [ids.kiki])
    await clock(`${SUNDAY} 11:15`)
    await t.db.exec('select private.notice_tick()')
    expect(await take()).toEqual(['belum ke pembina'])
  })

  it('LI-17: koordinator dikabari waktu dikirim, dan diingatkan besoknya pukul 18.00', async () => {
    await register('pembina')
    await register('superadmin')
    await register('stranger')
    await posts('Ibadah Reguler I', [ids.kiki], [ids.lina])
    let version = await save('superadmin', 0, await filled('superadmin'), 100_000)
    await submit('superadmin', version)
    expect(await take()).toEqual(['tanda_tangan ke pembina'])
    await clock('2027-01-04 17:59')
    await t.db.exec('select private.notice_tick()')
    expect(await take()).toEqual([])
    await clock('2027-01-04 18:00')
    await t.db.exec('select private.notice_tick(); select private.notice_tick()')
    expect((await take()).sort()).toEqual(['belum_tanda_tangan ke pembina', 'belum_tanda_tangan ke stranger'])
    await adjust('pembina', version++, 'Cek lagi jumlahnya')
    expect(await take()).toEqual(['penyesuaian ke superadmin'])
    // Koordinatornya tidak punya akun: wakilnya yang dikabari.
    await posts('Ibadah Reguler I', [ids.tono], [ids.lina])
    await submit('superadmin', version)
    expect(await take()).toEqual(['tanda_tangan ke stranger'])
    await t.as('stranger', 'select public.save_notice_choices(true, true, true, false)')
    await adjust('superadmin', version++, null)
    await submit('superadmin', version)
    expect(await take()).toEqual([])
  })

  it('LI-4, LI-5, dan LI-18: angka per ibadah baru muncul setelah ditandatangani', async () => {
    const kid = await t.addKid('Anak Contoh')
    await t.db.query("insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, 'Manual', private.clock())", [first, kid])
    let content = await filled()
    // Lina menggantikan Tono di WL 1. Kak Tamu melayani di dua tugas, dan tetap dihitung satu orang.
    content = { ...content, tasks: content.tasks.map((task) =>
      task.name === 'WL 1' ? { ...task, served: [{ id: ids.lina, name: '' }, { id: null, name: 'Kak Tamu' }] } : task.name === 'Doper' ? { ...task, served: [{ id: null, name: 'kak tamu' }] } : task) }
    const version = await save('pembina', 0, content, 100_000)
    expect((await rows('superadmin'))[0]).toMatchObject({ status: 'draf', numbers: null, present: 1 })
    await submit('pembina', version)
    await sign('pembina', version)
    expect((await rows('stranger'))[0]!.numbers).toEqual({
      kids: 32, hall: 7, companions: 5, helpers: 3, offering: null, signer: 'Kiki Contoh',
      changes: [{ task: 'WL 1', planned: ['Kak Tamu', 'Tono Contoh'], served: ['Kak Tamu', 'Lina Contoh'] }],
    })
  })
})

describe.runIf(__BRANCH__ === 'arcadia')('Laporan ibadah', () => {
  it('hanya untuk MDL', async () => {
    t = await openDatabase('arcadia')
    const id = await t.addService('Ibadah Anak Pagi')
    await expect(t.as('superadmin', 'select public.service_report($1)', [id])).rejects.toThrow('laporan_ibadah_tidak_tersedia')
    await expect(t.as('superadmin', "select public.service_report_rows('2025-26')")).rejects.toThrow('laporan_ibadah_tidak_tersedia')
    await expect(posts('Ibadah Anak Pagi', [await helper('Kiki Contoh', accounts.pembina.id)])).rejects.toThrow('laporan_ibadah_tidak_tersedia')
    expect((await t.one<{ r: { role: string } }>('pembina', 'select public.my_account() as r')).r.role).toBe('pembina')
    await t.as('superadmin', 'delete from public.services where id = $1', [id])
  })
})
