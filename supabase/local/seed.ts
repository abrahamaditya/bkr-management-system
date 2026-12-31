// Data karangan untuk server dev dan tes layar. Jamnya selalu mulai dari Minggu, 27 Desember 2026 pukul 09.20.
import type { PGlite } from '@electric-sql/pglite'
import type { BranchId } from '../../src/config/branch.ts'
import type { LocalAccounts } from '../import/read.ts'
import accounts from './accounts.json' with { type: 'json' }
import { runAs } from './database.ts'

const TODAY = '2026-12-27'

const KIDS: [string, string, string | null, string | null, string | null][] = [
  ['KZTR-4821', 'Abigail Wiryawan', '2018-03-14', 'SD Mentari', 'Ratna Wiryawan'],
  ['MPLD-1093', 'Benaya Kurnia', '2016-11-02', 'SD Harapan', 'Yusuf Kurnia'],
  ['QWEN-7750', 'Calista Darmadi', '2021-07-21', 'TK Pelangi', 'Lina Darmadi'],
  ['HVSA-3318', 'Dominic Suryanto', '2013-05-09', 'SMP Cendana', 'Andre Suryanto'],
  ['LOPB-9042', 'Eunike Halim', '2019-01-30', null, 'Mega Halim'],
  ['XRTY-6127', 'Filemon Adiputra', '2017-09-17', 'SD Mentari', 'Tono Adiputra'],
  ['BNGK-2284', 'Gracia Lesmana', '2020-12-29', 'TK Pelangi', 'Vera Lesmana'],
  ['DFCU-8816', 'Hizkia Pranoto', null, 'SD Harapan', 'Doni Pranoto'],
  ['WJKM-5503', 'Ivana Setiabudi', '2015-04-25', 'SD Cendana', 'Sinta Setiabudi'],
  ['TUVE-1479', 'Jonathan Wibisono', '2024-08-11', null, 'Rudi Wibisono'],
  ['YHNA-7361', 'Kezia Gunardi', '2018-10-05', 'SD Harapan', 'Fenny Gunardi'],
  ['PLMX-3952', 'Leonard Santika', '2012-02-19', 'SMP Cendana', 'Hadi Santika'],
  ['ECRS-6640', 'Miriam Tanujaya', '2022-06-08', 'TK Pelangi', 'Dewi Tanujaya'],
  ['ZASQ-2075', 'Nathanael Oentoro', '2016-08-23', 'SD Mentari', 'Budi Oentoro'],
  ['GBVF-9187', 'Olivia Hartanto', '2019-12-27', 'SD Mentari', 'Sari Hartanto'],
  ['RKWI-4416', 'Petra Nugraha', '2017-02-13', 'SD Harapan', 'Agus Nugraha'],
  ['UJMN-8230', 'Rachel Budiman', '2014-07-07', 'SD Cendana', 'Nita Budiman'],
  ['OQPC-5698', 'Samuel Hendrawan', '2020-03-31', 'TK Pelangi', 'Eko Hendrawan'],
]
/** Anak lain sudah terdaftar sejak Januari 2025. */
const JOINED: Record<string, string> = { 'QWEN-7750': '2026-10-25', 'LOPB-9042': '2026-11-08', 'OQPC-5698': '2026-10-11', 'GBVF-9187': '2026-12-06' }
const GROUPS = ['Champion', 'Joyful', 'Love', 'Warrior']
const GEMAR = [null, 'Rajin', 'Kadang', 'Sangat Rajin', 'Jarang']
const SUNDAYS = ['10-04', '10-11', '10-18', '10-25', '11-01', '11-08', '11-15', '11-22', '11-29', '12-06', '12-13', '12-20']

const TODAYS: Record<BranchId, [string, string, [number, string][]][]> = {
  arcadia: [
    ['Ibadah Anak Pagi', '09:00', [[1, '08:52'], [5, '08:58'], [8, '09:03'], [13, '09:11']]],
    ['Menara Doa', '15:00', []],
    ['Ibadah Anak Sore', '17:00', []],
  ],
  mdl: [
    ['Ibadah Reguler I', '07:30', [[3, '07:21'], [11, '07:26'], [16, '07:34']]],
    ['Ibadah Reguler II', '09:30', [[0, '09:08'], [10, '09:14']]],
    ['English Service II', '09:30', [[16, '09:12']]],
    ['Ibadah Reguler III', '11:30', []],
    ['Ibadah Reguler IV', '13:30', []],
    ['Ibadah Reguler V', '16:30', []],
  ],
}

/** Enam orang per pasukan, dengan pembagian tugas yang sama. */
const HELPERS: [string, string[]][] = [
  ['Pasukan 1', ['Aurelia Mahesti', 'Bramantyo Wijana', 'Cornelia Praba', 'Daneswara Tjipta', 'Estherina Kalyana', 'Fabianus Laksana']],
  ['Pasukan 2', ['Galuh Permadi', 'Hanania Sudarma', 'Immanuel Raharja', 'Jesslyn Ardiwinata', 'Krisna Baskoro', 'Lavinia Setyadi']],
  ['Pasukan 3', ['Mikhael Danuarta', 'Nadine Kertajaya', 'Oktavian Purwita', 'Priskila Wardhana', 'Quinta Larasati', 'Rafael Suwandi']],
  ['Pasukan 4', ['Stefani Adikara', 'Timotius Gunadarma', 'Ursula Paramita', 'Valentino Hadinata', 'Widya Saraswati', 'Xaverius Bintara']],
  ['Pasukan 5', ['Yemima Kusuma', 'Zefanya Dirgantara', 'Adriel Natakusuma', 'Beatrice Sanjaya', 'Clement Wiradarma', 'Dorothea Lukito']],
  ['English Service', ['Edgar Mulyana', 'Felicia Hardiman', 'Gideon Pramudya', 'Harriet Salim', 'Isaac Tanuwijaya', 'Joanna Widjojo']],
]
/** Yang panggilannya berbeda dari nama depannya. */
const NICKNAMES: Record<string, string> = { [accounts.pembina.name]: accounts.pembina.nickname, 'Dorothea Lukito': 'Thea', 'Fabianus Laksana': 'Fabi', 'Hanania Sudarma': 'Nia', 'Oktavian Purwita': 'Okta', 'Xaverius Bintara': 'Vero' }
const STANDINGS = ['pembina', 'pembina', 'pembina', 'asisten', 'asisten', 'aktivis']
/** PB-8. Orang kelima di setiap pasukan belum diisi. */
const FAITH: ([kom: string, baptized: boolean, cool: string] | null)[] = [['KOM 200', true, 'Youth'], ['KOM 100', true, 'JC'], ['Belum', true, 'Anak'], ['KOM Junior', false, 'Belum'], null, ['KOM 100', true, 'Umum']]
const DUTIES = [['WL', 'Singer', 'Firman'], ['Pemusik', 'Soundman'], ['Doa', 'Firman'], ['Usher', 'Asisten'], ['Media', 'Perlengkapan', 'Soundman'], ['Laporan', 'Asisten', 'Usher']]

/** Jam database berjalan dari 09.20 (atau dari `start`) dan mengulang setiap 90 menit, jadi selalu ada absen yang sedang buka. */
export const useSampleClock = (db: PGlite, start = '09:20') =>
  db.exec(`
    create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$
      select timestamptz '${TODAY} ${start}+07'
        + make_interval(secs => mod(extract(epoch from now() - timestamptz '${new Date().toISOString()}'), 5400)::double precision)
    $$;`)

/** Satu akun yang menunggu persetujuan. */
const seedWaiting = (db: PGlite) =>
  db.query(
    `insert into public.profiles (user_id, full_name, nickname, birth_date, address, requested_at)
     values ($1, $2, $3, coalesce((select birth_date from public.helpers where name = $2), '1998-05-02'), 'Jl. Contoh No. 40, Tangerang', '2026-12-26 19:05+07')`,
    [accounts.menunggu.id, accounts.menunggu.name, accounts.menunggu.nickname],
  )

/** Akun contohnya memakai pembina asli, supaya Jadwal Saya dan Penggembalaan bisa dibuka. */
async function linkAccounts(db: PGlite, names: LocalAccounts) {
  for (const role of ['pembina', 'superadmin'] as const) {
    const name = names[role]
    if (!name) continue
    const { affectedRows } = await db.query(
      `update public.profiles p set helper_id = h.id, full_name = h.name, nickname = coalesce(h.nickname, split_part(h.name, ' ', 1))
       from public.helpers h where h.name = $2 and p.user_id = $1`,
      [accounts[role].id, name],
    )
    if (!affectedRows) throw new Error(`Pembina untuk akun ${role} di pembina.json tidak ada di daftarnya`)
  }
}

async function seedHelpers(db: PGlite, branch: BranchId) {
  const people = HELPERS.slice(0, branch === 'mdl' ? 6 : 2).flatMap(([team, names]) => names.map((name, i) => ({ team, name, duties: DUTIES[i]! })))
  const ids = new Map<string, string>()
  for (const [i, { team, name, duties }] of people.entries()) {
    const { rows } = await db.query<{ id: string }>(
      'insert into public.helpers (name, mobile, birth_date, duties, teams, active, standing, nickname) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id',
      [name, i % 9 === 4 ? null : `0813000${2000 + i * 41}`, `${1980 + ((i * 7) % 26)}-${String(((i * 5) % 12) + 1).padStart(2, '0')}-${String(((i * 11) % 28) + 1).padStart(2, '0')}`, branch === 'mdl' ? duties : [], branch === 'mdl' ? [team] : [], i !== 11, branch === 'mdl' ? STANDINGS[i % 6] : null, i % 6 === 4 ? null : (NICKNAMES[name] ?? name.split(' ')[0])],
    )
    ids.set(name, rows[0]!.id)
    const faith = branch === 'mdl' && FAITH[i % 6]
    if (faith) await db.query('insert into public.helper_faith (helper_id, kom, baptized, cool) values ($1, $2, $3, $4)', [rows[0]!.id, ...faith])
  }
  for (const { id, name } of [accounts.pembina, accounts.superadmin])
    await db.query('update public.profiles set helper_id = $2 where user_id = $1', [id, ids.get(name)])
  await seedWaiting(db)
  if (branch !== 'mdl') return

  const { rows: tasks } = await db.query<{ id: string; section: string; duty: string; position: number; team: string | null; block: string }>(
    'select r.id, r.section, r.duty, r.position, b.team, b.name as block from public.roster_rows r join public.roster_blocks b on b.id = r.block_id',
  )
  const entries: { row_id: string; day: string; helper_id: string }[] = []
  for (const [week, day] of ['2026-12-06', '2026-12-13', '2026-12-20', TODAY].entries())
    for (const task of tasks) {
      // Minggu terakhir sengaja baru terisi sebagian.
      if (day === TODAY && (task.section === 'Pengajaran' || task.section === 'Laporan')) continue
      const able = people.filter((person) => person.team === task.team && person.duties.includes(task.duty))
      const person = able[(task.position + week) % (able.length || 1)]
      if (person) entries.push({ row_id: task.id, day, helper_id: ids.get(person.name)! })
    }
  // Satu orang di dua ibadah yang jamnya sama, untuk mencoba peringatannya.
  const usher = tasks.find((task) => task.block === 'English Service II' && task.duty === 'Usher')!
  entries.push({ row_id: usher.id, day: TODAY, helper_id: ids.get('Jesslyn Ardiwinata')! })
  await db.query(
    `insert into public.roster_entries (row_id, day, helper_id)
     select row_id, day, helper_id from jsonb_to_recordset($1::jsonb) as e(row_id uuid, day date, helper_id uuid)`,
    [JSON.stringify(entries)],
  )
  await db.exec(`insert into public.roster_days (day, dress_code) values
    ('2026-12-06', 'Biru'), ('2026-12-13', 'Merah putih'), ('2026-12-20', 'Bebas rapi'), ('${TODAY}', 'Colorful')`)
  await db.query('insert into public.helper_leaves (helper_id, day) values ($1, $2)', [ids.get('Priskila Wardhana'), TODAY])
  await db.exec("insert into public.roster_months (month, made_at) values ('2026-12-01', '2026-11-20 19:00+07')")
  await publish(db, '2026-12-01')
}

/** JD-11: jadwal yang belum terbit hanya terlihat superadmin. */
const publish = (db: PGlite, month: string) =>
  db.query(
    `insert into public.roster_publications (month, published_at, told)
     select $1::date, ($1::date - 14)::timestamp at time zone 'Asia/Jakarta', coalesce((select jsonb_object_agg(helper_id, print) from private.roster_prints($1::date)), '{}')`,
    [month],
  )

/** GB-2, hanya MDL. Pembagiannya tidak rata. Lavinia Setyadi tidak aktif tetapi punya anak, dan dua anak belum punya gembala. */
const FLOCKS: Record<string, number[]> = {
  'Aurelia Mahesti': [0, 1, 4, 10, 14],
  'Bramantyo Wijana': [3, 11, 16],
  'Cornelia Praba': [2, 6, 9, 12, 17, 7],
  'Galuh Permadi': [5, 8, 15],
  'Lavinia Setyadi': [13],
}
const seedFlocks = async (db: PGlite) => {
  for (const [name, kids] of Object.entries(FLOCKS))
    await db.query('insert into public.shepherds (kid_id, helper_id) select unnest($1::text[]), id from public.helpers where name = $2', [kids.map((i) => KIDS[i]![0]), name])
  // GB-8: satu anak pernah pindah, dan satu anak pernah dilepas sebelum punya gembala lagi.
  const changes = Object.entries(FLOCKS).flatMap(([helper, kids]) =>
    kids.flatMap((i): [kid: number, at: string, from: string | null, to: string | null][] =>
      i === 14
        ? [[i, '2026-09-06 12:30', null, 'Bramantyo Wijana'], [i, '2026-11-15 13:05', 'Bramantyo Wijana', helper]]
        : i === 7
          ? [[i, '2026-09-06 12:30', null, 'Aurelia Mahesti'], [i, '2026-10-04 12:10', 'Aurelia Mahesti', null], [i, '2026-10-11 12:20', null, helper]]
          : [[i, '2026-09-06 12:30', null, helper]],
    ),
  )
  await db.query(
    `insert into public.audit_log (at, actor, actor_role, action, subject, detail)
     select (c ->> 1)::timestamp at time zone 'Asia/Jakarta', $2, 'superadmin', case when c ->> 3 is null then 'gembala_dilepas' else 'gembala_diubah' end, k.id,
       jsonb_build_object('nama', k.name, 'sebab', 'manual', 'dari', f.name, 'dari_id', f.id, 'menjadi', t.name, 'menjadi_id', t.id)
     from jsonb_array_elements($1::jsonb) c join public.kids k on k.id = c ->> 0
     left join public.helpers f on f.name = c ->> 2 left join public.helpers t on t.name = c ->> 3
     order by 1`,
    [JSON.stringify(changes.map(([i, ...rest]) => [KIDS[i]![0], ...rest])), accounts.superadmin.id],
  )
}

/** Hanya untuk server dev: beberapa anak pernah ikut dua ibadah dalam sehari, supaya angka penggembalaan bervariasi. Ditambah tiga ibadah khusus untuk Rekap. */
export async function seedSecondServices(db: PGlite) {
  for (const [week, day] of SUNDAYS.entries())
    for (const [n, [name, time]] of ([['Ibadah Reguler II', '09:30'], ['Ibadah Reguler III', '11:30']] as const).entries())
      await db.query(
        `with s as (insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id)
         insert into public.attendance (service_id, kid_id, method, attended_at)
         select s.id, k.id, 'Manual', $4 from s, public.kids k where k.id = any ($5) and k.created_at < $4`,
        [name, `2026-${day}`, time, `2026-${day} ${time}+07`, KIDS.filter((_, i) => (i * 3 + week + n * 2) % 5 === 0 || (n === 1 && i % 6 === 3)).map(([id]) => id)],
      )
  for (const [n, [name, time]] of ([['Ibadah KKR Reguler I', '09:00'], ['Ibadah KKR Reguler II', '11:00'], ['KKR English Service II', '11:00']] as const).entries())
    await db.query(
      `with s as (insert into public.services (name, service_date, start_time) values ($1, '2026-11-14', $2) returning id)
       insert into public.attendance (service_id, kid_id, method, attended_at)
       select s.id, k.id, case when k.card_printed then 'Scan QR' else 'Manual' end, $3 from s, public.kids k where k.id = any ($4) and k.created_at < $3`,
      [name, time, `2026-11-14 ${time}+07`, KIDS.filter((_, i) => (n < 2 ? i % 2 === n : i % 5 === 2)).map(([id]) => id)],
    )
}

type Named = { id: string | null; name: string }
interface SampleReport {
  classes: { name: string; kids: number | null; lesson: string; activity: string }[]
  tasks: { name: string; served: Named[] }[]
}
const SCRIBBLE = 'M180 260L230 120L290 90L300 180L250 280L340 200L400 150L420 240L480 170L540 230L600 160L640 240L720 190L820 210M220 300L520 290L800 300'
const LESSONS = [['Daniel di Gua Singa', 'Mewarnai singa'], ['Kelahiran Yesus', 'Membuat bintang'], ['Orang Majus', 'Menyanyi bersama']] as const

/** Hanya untuk server dev: laporan Desember dalam semua keadaannya, supaya setiap layarnya bisa dicoba (LI-1 sampai LI-14). */
export async function seedReports(db: PGlite) {
  await db.exec("update public.app_settings set reports_from = '2026-12-01'")
  for (const [service, post, name] of [
    // Akun contoh pembina hanya Penggerak, karena koordinator dan wakilnya menjadi superadmin (LI-9).
    ['Ibadah Reguler I', 'koordinator', 'Mikhael Danuarta'], ['Ibadah Reguler I', 'wakil', 'Cornelia Praba'], ['Ibadah Reguler I', 'penggerak', 'Aurelia Mahesti'],
    ['Ibadah Reguler II', 'koordinator', 'Galuh Permadi'], ['Ibadah Reguler II', 'wakil', 'Hanania Sudarma'], ['Ibadah Reguler II', 'penggerak', 'Mikhael Danuarta'],
    ['Ibadah Reguler III', 'koordinator', 'Mikhael Danuarta'],
  ])
    await db.query('insert into public.report_posts (service_name, post, helper_id) select $1, $2, id from public.helpers where name = $3', [service, post, name])
  const { rows: helpers } = await db.query<Named>("select id, name from public.helpers where active order by name")
  const { rows: services } = await db.query<{ id: string; name: string; day: string; present: number; status: string }>(
    `select s.id, s.name, s.service_date::text as day, (select count(*)::integer from public.attendance a where a.service_id = s.id) as present,
       case when s.service_date < '2026-12-20' then 'ditandatangani' when s.name = 'Ibadah Reguler I' then 'menunggu' else 'penyesuaian' end as status
     from public.services s where s.service_date in ('2026-12-06', '2026-12-13', '2026-12-20') and s.name in ('Ibadah Reguler I', 'Ibadah Reguler II') order by s.service_date, s.start_time`,
  )
  for (const [n, { id, name, day, present, status }] of services.entries()) {
    const filler = name === 'Ibadah Reguler I' ? accounts.pembina.id : accounts.superadmin.id
    await runAs(db, filler, async (tx) => {
      const { content } = (await tx.query<{ r: { content: SampleReport } }>('select public.service_report($1) as r', [id])).rows[0]!.r
      const classes = content.classes.map((item, i, all) => {
        const share = Math.floor(present / all.length) + (i < present % all.length ? 1 : 0)
        const [lesson, activity] = LESSONS[(n + i) % 3]!
        return { ...item, kids: share + (i === 0 ? n % 3 : 0), lesson, activity }
      })
      const tasks = content.tasks.map((task, i) => ({
        ...task,
        served: /^hitung persembahan/i.test(task.name) ? [helpers[n + 3]!, helpers[n + 9]!] : task.served.length > 0 && i % 6 !== 2 ? task.served : [helpers[(n * 5 + i) % helpers.length]!],
      }))
      const filled = { ...content, classes, tasks, companions: 4 + (n % 4), hall: n % 2 === 0 ? 2 + n : null, receiver: '', remarks: n === 1 ? 'Pendingin ruangan kelas kecil perlu diservis.' : '' }
      const { rows } = await tx.query<{ v: number }>('select public.save_service_report($1, 0, $2, $3) as v', [id, JSON.stringify(filled), 850_000 + n * 137_500])
      const version = rows[0]!.v
      if (status === 'ditandatangani') return void (await tx.query('select public.sign_service_report($1, $2, $3)', [id, version, SCRIBBLE]))
      await tx.query('select public.submit_service_report($1, $2)', [id, version])
    })
    if (status === 'penyesuaian')
      await runAs(db, accounts.superadmin.id, async (tx) => {
        const { version } = (await tx.query<{ r: { version: number } }>('select public.service_report($1) as r', [id])).rows[0]!.r
        await tx.query('select public.adjust_service_report($1, $2, $3)', [id, version, 'Jumlah anak kelas kecil belum sama dengan catatan di kertas.'])
      })
    await db.query(
      `with moved as (update public.service_reports set updated_at = $2, submitted_at = case when submitted_at is not null then $2::timestamptz end, signed_at = case when signed_at is not null then $2::timestamptz end where service_id = $1)
       update public.service_report_events set at = $2 where service_id = $1`,
      [id, `${day} ${name === 'Ibadah Reguler I' ? '09:40' : '11:45'}+07`],
    )
  }
  await db.exec('delete from private.signatures')
}

/**
 * Hanya untuk server dev yang memakai ekspor aplikasi lama (DATA_ASLI). Ekspornya tidak berisi jadwal, dan pembinanya hanya ada kalau ada pembina.json.
 * Kalau pembinanya asli, tidak ada pembina dan jadwal Desember karangan. Yang karangan tinggal beberapa tugas Januari untuk dua akun contohnya.
 * Yang ditambahkan di sini tidak pernah menyangkut anak: tidak ada absen, uang, gembala, atau isi laporan karangan.
 * Kalau ekspornya sudah berisi hari contoh, kegiatannya dibiarkan apa adanya dan jamnya mulai setelah absen terakhir di hari itu.
 */
export async function seedAroundExport(db: PGlite, branch: BranchId, names: LocalAccounts = {}) {
  const { rows } = await db.query<{ start: string }>(
    `select to_char(least(timestamp '${TODAY} 22:00', greatest(timestamp '${TODAY} 09:20', max(a.attended_at at time zone 'Asia/Jakarta') + interval '5 minutes')), 'HH24:MI') as start
     from public.attendance a join public.services s on s.id = a.service_id where s.service_date = $1`,
    [TODAY],
  )
  await useSampleClock(db, rows[0]!.start)
  const real = await db.query('select 1 from public.helpers limit 1')
  if (real.rows.length > 0) {
    await linkAccounts(db, names)
    await seedWaiting(db)
  } else await seedHelpers(db, branch)
  await db.query(
    `insert into public.services (name, service_date, start_time)
     select name, $1, start_time from public.services
     where service_date = (select max(service_date) from public.services where extract(isodow from service_date) = 7 and service_date < $1)
       and not exists (select 1 from public.services where service_date = $1) order by start_time, name`,
    [TODAY],
  )
  if (branch !== 'mdl') return
  await seedUpcoming(db)
  // Kegiatan lama tidak ditagih laporannya.
  await db.query('update public.app_settings set reports_from = $1', [TODAY])
}

/** Hanya untuk server dev: jadwal Januari sudah terbit, dan Februari belum dibuat supaya Buat jadwal dan Terbitkan bisa dicoba. */
export async function seedUpcoming(db: PGlite) {
  for (const [day, block, task, account] of [
    ['2027-01-03', 'Ibadah Reguler I', 'WL 1', accounts.pembina],
    ['2027-01-03', 'Ibadah Reguler III', 'Pendoa 1', accounts.pembina],
    ['2027-01-10', 'Ibadah Reguler I', 'Doper', accounts.pembina],
    ['2027-01-03', 'Ibadah Reguler II', 'WL 1', accounts.superadmin],
    ['2027-01-03', 'Ibadah Reguler II', 'Doper', accounts.superadmin],
    ['2027-01-03', 'Ibadah Reguler IV', 'Pemusik', accounts.superadmin],
  ] as const)
    await db.query(
      `insert into public.roster_entries (row_id, day, helper_id)
       select r.id, $1, p.helper_id from public.roster_rows r join public.roster_blocks b on b.id = r.block_id, public.profiles p
       where b.name = $2 and r.name = $3 and p.user_id = $4 and p.helper_id is not null`,
      [day, block, task, account.id],
    )
  await db.exec("insert into public.roster_days (day, dress_code) values ('2027-01-03', 'Putih')")
  await db.exec("insert into public.roster_months (month, made_at) values ('2027-01-01', private.clock())")
  await db.exec('select private.sync_services()')
  await publish(db, '2027-01-01')
}

/** Dua batch lama, satu kartu yang pernah dicetak ulang, dua laporan yang menunggu batch berikutnya, dan satu laporan yang dibatalkan. */
async function seedCards(db: PGlite) {
  for (const [i, [created, printed]] of [['2026-02-08', '2026-02-15'], ['2026-08-02', '2026-08-09']].entries())
    await db.query(
      `with batch as (insert into public.card_batches (number, created_at, printed_at) values ($1, $2, $3) returning id)
       insert into public.card_prints (batch_id, kid_id)
       select batch.id, k.id from batch, public.kids k where k.card_printed and (k.id = any ($4)) = $5`,
      [i + 1, `${created} 12:00+07`, `${printed} 10:00+07`, KIDS.slice(0, 11).map(([id]) => id), i === 0],
    )
  await db.exec(`
    insert into public.card_prints (batch_id, kid_id, reason) select id, 'MPLD-1093', 'hilang' from public.card_batches where number = 2;
    insert into public.card_events (kid_id, at, actor, actor_role, kind, batch_number)
      select p.kid_id, b.printed_at, '${accounts.superadmin.id}', 'superadmin', case when p.reason is null then 'dicetak' else 'dicetak_ulang' end, b.number
      from public.card_prints p join public.card_batches b on b.id = p.batch_id order by b.number;
    insert into public.card_events (kid_id, at, actor, actor_role, kind)
      select p.kid_id, b.printed_at + interval '7 days', '${accounts.pembina.id}', 'pembina', 'diambil'
      from public.card_prints p join public.card_batches b on b.id = p.batch_id join public.kids k on k.id = p.kid_id where k.card_delivered;
    insert into public.card_payments (kid_id, reason, recorded_at, recorded_by, recorded_role, fee, paid_on, paid_with, cancelled_at) values
      ('MPLD-1093', 'hilang', '2026-07-26 10:20+07', '${accounts.pembina.id}', 'pembina', 20000, '2026-07-26', 'transfer', null),
      ('${KIDS[2]![0]}', 'rusak', '2026-12-13 10:05+07', '${accounts.superadmin.id}', 'superadmin', 20000, '2026-12-13', 'cash', '2026-12-13 10:30+07'),
      ('YHNA-7361', 'hilang', '2026-12-20 10:15+07', '${accounts.pembina.id}', 'pembina', 20000, '2026-12-20', 'cash', null),
      ('RKWI-4416', 'rusak', '2026-12-20 11:40+07', '${accounts.pembina.id}', 'pembina', 20000, '2026-12-19', 'transfer', null);
    update public.card_payments set batch_id = (select id from public.card_batches where number = 2) where kid_id = 'MPLD-1093';
    insert into public.card_requests (kid_id, reason, requested_at, payment_id)
      select kid_id, reason, recorded_at, id from public.card_payments where kid_id in ('YHNA-7361', 'RKWI-4416');
    insert into public.card_events (kid_id, at, actor, actor_role, kind, payment_id)
      select kid_id, recorded_at, recorded_by, recorded_role, reason, id from public.card_payments;
    insert into public.card_events (kid_id, at, actor, actor_role, kind)
      select kid_id, cancelled_at, recorded_by, recorded_role, 'laporan_dibatalkan' from public.card_payments where cancelled_at is not null`)
}

export async function seedSampleData(db: PGlite, branch: BranchId) {
  const arcadia = branch === 'arcadia'
  await useSampleClock(db)

  // Papi dan mami bergantian. Anak pertama punya ketiganya.
  for (const [i, [id, name, birthDate, school, parent]] of KIDS.entries())
    await db.query(
      `insert into public.kids (id, name, birth_date, school, father_name, mother_name, guardian_name, mobile, address, group_name, card_printed, card_delivered, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        id, name, birthDate, school,
        i % 2 ? parent : i === 0 ? 'Hendra Wiryawan' : null, i % 2 ? null : parent, i === 0 ? 'Oma Lestari' : null,
        i % 7 === 3 ? null : `0812000${1000 + i * 37}`,
        `Jl. Contoh No. ${i + 1}, Tangerang`,
        arcadia ? GROUPS[i % 4] : null,
        !arcadia && i % 5 !== 4,
        !arcadia && i % 5 < 3,
        JOINED[id] ?? '2025-01-01',
      ],
    )
  await seedHelpers(db, branch)
  if (!arcadia) {
    // Bawaannya hari ini menurut jam komputer, padahal hari contohnya tetap.
    await db.query('update public.app_settings set reports_from = $1', [TODAY])
    await seedFlocks(db)
    await seedCards(db)
  }
  // Satu anak yang belum pernah hadir, dan satu data dobel untuk mencoba penggabungan.
  await db.exec(`insert into public.kids (id, name, birth_date, created_at) values
    ('THEO-0001', 'Theo Marcellino', '2018-05-20', '2026-12-20'),
    ('DBLE-0002', 'Kezia Gunadi', null, '2026-11-01')`)

  const addService = async (name: string, date: string, time: string) =>
    (await db.query<{ id: string }>('insert into public.services (name, service_date, start_time) values ($1, $2, $3) returning id', [name, date, time])).rows[0]!.id
  const attend = async (serviceId: string, kidId: string, at: string, method = 'Manual') => {
    if (at < (JOINED[kidId] ?? '')) return
    await db.query('insert into public.attendance (service_id, kid_id, method, attended_at) values ($1, $2, $3, $4)', [serviceId, kidId, method, at])
  }
  const main = TODAYS[branch][0]![0]
  const mainTime = TODAYS[branch][0]![1]

  for (const date of ['2025-11-09', '2025-11-16']) {
    const id = await addService(main, date, mainTime)
    for (const [i, [kidId]] of KIDS.entries()) if (i % 3 === 0) await attend(id, kidId, `${date} ${mainTime}+07`)
  }
  if (arcadia)
    await db.exec(`
      update public.periods set is_active = false, closed_at = '2026-06-28' where name = '2025-26';
      insert into public.periods (name, is_active) values ('2026-27', true);`)

  for (const [week, day] of SUNDAYS.entries()) {
    const date = `2026-${day}`
    const id = await addService(main, date, mainTime)
    for (const [i, [kidId]] of KIDS.entries()) if ((i * 5 + week * 3) % 7 > 1) await attend(id, kidId, `${date} ${mainTime}+07`)
    if (!arcadia && week > 8) await attend(id, 'DBLE-0002', `${date} ${mainTime}+07`)
  }
  for (const [name, time, present] of TODAYS[branch]) {
    const id = await addService(name, TODAY, time)
    for (const [i, at] of present) await attend(id, KIDS[i]![0], `${TODAY} ${at}+07`, !arcadia && i % 3 !== 0 ? 'Scan QR' : 'Manual')
  }
  if (!arcadia) return

  await db.exec(`
    insert into public.kid_points (kid_id, period, kehadiran)
    select a.kid_id, s.period, 10 * count(*) from public.attendance a join public.services s on s.id = a.service_id group by 1, 2`)
  for (const [i, [kidId]] of KIDS.entries())
    await db.query(
      `insert into public.kid_points (kid_id, period, hafalan, menara_doa, jiwa_baru, aktivitas, gemar) values ($1, '2026-27', $2, $3, $4, $5, $6)
       on conflict (kid_id, period) do update set hafalan = excluded.hafalan, menara_doa = excluded.menara_doa,
         jiwa_baru = excluded.jiwa_baru, aktivitas = excluded.aktivitas, gemar = excluded.gemar`,
      [kidId, (i * 20) % 70, (i * 10) % 40, i % 4 === 0 ? 10 : 0, (i * 10) % 50, GEMAR[i % 5]],
    )
  // Contoh catatan perubahan poin.
  await db.exec(`insert into public.audit_log (at, actor, actor_role, action, subject, detail) values
    ('2026-12-13 10:42+07', '${accounts.pembina.id}', 'pembina', 'poin_diubah', 'KZTR-4821', '{"periode": "2026-27", "kategori": "jiwa_baru", "perubahan": 10, "menjadi": 10, "sebab": "manual"}'),
    ('2026-12-20 09:31+07', '${accounts.pembina.id}', 'pembina', 'poin_diubah', 'KZTR-4821', '{"periode": "2026-27", "kategori": "kehadiran", "perubahan": -10, "menjadi": 80, "sebab": "batal_absen", "kegiatan": "Ibadah Anak Pagi"}'),
    ('2026-12-20 11:05+07', '${accounts.superadmin.id}', 'superadmin', 'gemar_diubah', 'MPLD-1093', '{"periode": "2026-27", "dari": null, "menjadi": "Rajin"}')`)
}
