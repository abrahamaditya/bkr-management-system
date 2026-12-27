// Data karangan dalam jumlah besar, untuk mengukur kecepatan. Data asli MDL per Desember 2026: 1.435 anak, 388 kegiatan, 14.550 absen.
import type { BranchId } from '../../src/config/branch.ts'

type Query = (sql: string, params?: unknown[]) => Promise<unknown>

const FIRST = ['Abner', 'Bunga', 'Cakra', 'Dinda', 'Elvano', 'Fiona', 'Gilang', 'Hana', 'Indra', 'Jovita', 'Kenzo', 'Laras', 'Mika', 'Naya', 'Osvaldo', 'Putri', 'Raka', 'Sekar', 'Tirta', 'Vania']
const LAST = ['Adiwangsa', 'Bratadikara', 'Cendekia', 'Darmaputra', 'Ekaprasetya', 'Firmansyah', 'Gunawijaya', 'Handoko', 'Iskandar', 'Jayakusuma', 'Kartawidjaja', 'Loekito', 'Mangkubumi', 'Notokusumo', 'Prawira', 'Rahardian', 'Sasongko', 'Tedjakusuma', 'Utomo', 'Wicaksono']
const SERVICES: Record<BranchId, [string, string][]> = {
  mdl: [['Ibadah Reguler I', '07:30'], ['Ibadah Reguler II', '09:30'], ['English Service II', '09:30'], ['Ibadah Reguler III', '11:30'], ['English Service III', '11:30'], ['Ibadah Reguler IV', '13:30'], ['Ibadah Reguler V', '16:30'], ['Ibadah Reguler VI', '18:30']],
  arcadia: [['Ibadah Anak Pagi', '09:00'], ['Menara Doa', '15:00'], ['Ibadah Anak Sore', '17:00']],
}
const SCALE = { mdl: { kids: 1435, present: 0.62 }, arcadia: { kids: 192, present: 0.9 } }

/** Selalu menghasilkan data yang sama. Setiap tahun tambahan menambah kegiatan, absen, dan 40% anak baru. */
export async function seedLarge(query: Query, branch: BranchId, years = 1) {
  const { kids, present } = SCALE[branch]
  const total = Math.round(kids * (1 + (years - 1) * 0.4))
  // Angka acak 0 sampai 1 yang tetap untuk isi yang sama.
  await query(`create or replace function pg_temp.dice(p text) returns double precision language sql immutable as $$ select (('x' || substr(md5(p), 1, 7))::bit(28)::int)::double precision / 268435456 $$`)
  await query(
    `insert into public.kids (id, name, birth_date, address, mobile, parent_name, school, group_name, card_printed, card_delivered, created_at)
     select chr(65 + i / 17576 % 26) || chr(65 + i / 676 % 26) || chr(65 + i / 26 % 26) || chr(65 + i % 26) || '-' || lpad((i * 7919 % 10000)::text, 4, '0'),
       ($1::text[])[1 + i % 20] || ' ' || ($2::text[])[1 + i / 20 % 20] || ' ' || chr(65 + i / 400 % 26) || chr(97 + i / 10400 % 26) || 'a',
       case when i % 8 = 0 then null else date '2012-01-01' + (pg_temp.dice('lahir' || i) * 4700)::int end,
       'Jl. Contoh Besar No. ' || i || ', Tangerang', '0813' || lpad(i::text, 8, '0'), 'Orang Tua ' || i, case when i % 5 = 0 then null else 'SD Contoh ' || i % 40 end,
       case when $3 then (array['Champion', 'Joyful', 'Love', 'Warrior'])[1 + i % 4] end, not $3 and i % 2 = 0, not $3 and i % 4 = 0,
       timestamptz '2026-12-20 08:00+07' - make_interval(days => (pg_temp.dice('daftar' || i) * 365 * $5)::int)
     from generate_series(0, $4 - 1) i`,
    [FIRST, LAST, branch === 'arcadia', total, years],
  )
  if (branch === 'arcadia')
    for (let year = 2026 - years; year < 2026; year++)
      await query(`insert into public.periods (name, is_active, closed_at) values ($1, false, now()) on conflict do nothing`, [`${year - 1}-${String(year).slice(2)}`])
  await query(
    `insert into public.services (name, service_date, start_time)
     select n.name, d::date, n.time::time from generate_series(timestamp '2026-12-20' - make_interval(days => 364 * $1), '2026-12-20', '7 days') d,
       unnest($2::text[], $3::text[]) as n(name, time) on conflict do nothing`,
    [years, SERVICES[branch].map(([name]) => name), SERVICES[branch].map(([, time]) => time)],
  )
  // Sebagian kecil anak hadir hampir setiap minggu, sisanya jarang. Kebanyakan selalu datang di jam yang sama.
  await query(
    `with days as (select service_date as day, array_agg(id order by start_time, name) as ids, array_agg(start_time order by start_time, name) as times from public.services group by 1)
     insert into public.attendance (service_id, kid_id, method, attended_at)
     select ids[pick], kid_id, 'Manual', (day + times[pick]) at time zone 'Asia/Jakarta' + make_interval(secs => pg_temp.dice(kid_id || 'jam' || day) * 1500)
     from (
       select d.*, k.id as kid_id, 1 + (pg_temp.dice(k.id || case when pg_temp.dice(k.id || 'pindah' || day) < 0.8 then '' else day::text end) * (cardinality(ids) - 0.001))::int % cardinality(ids) as pick
       from days d join public.kids k on k.created_at < (d.day + time '23:00') at time zone 'Asia/Jakarta'
       where pg_temp.dice(k.id || day) < power(pg_temp.dice(k.id || 'rajin'), 2) * $1
     ) x on conflict do nothing`,
    [present],
  )
  if (branch === 'arcadia')
    await query(
      `insert into public.kid_points (kid_id, period, kehadiran, hafalan)
       select a.kid_id, s.period, count(*) * 10, 10 * (pg_temp.dice(a.kid_id || s.period) * 20)::int from public.attendance a join public.services s on s.id = a.service_id group by 1, 2
       on conflict do nothing`,
    )
  if (branch === 'mdl') {
    // Semua anak punya gembala, dan sepertiganya pindah gembala setiap tahun.
    await query(`insert into public.helpers (name) select ($1::text[])[1 + i % 20] || ' Pembina ' || i from generate_series(1, 40) i`, [FIRST])
    await query(
      `with h as (select array_agg(id order by name) as ids, array_agg(name order by name) as names from public.helpers),
         k as (select id, name, row_number() over (order by id) as n from public.kids where id not in (select kid_id from public.shepherds)),
         moves as (select k.*, y, 1 + (n + y) % 40 as new, case when y > 0 then 1 + (n + y - 1) % 40 end as old from k, generate_series(0, $1) y where y = 0 or n % 3 = y % 3)
       insert into public.audit_log (at, actor_role, action, subject, detail)
       select timestamptz '2026-12-20 12:00+07' - make_interval(days => 365 * ($1 - y)), 'superadmin', 'gembala_diubah', id,
         jsonb_build_object('nama', name, 'sebab', 'manual', 'dari', names[old], 'dari_id', ids[old], 'menjadi', names[new], 'menjadi_id', ids[new])
       from moves, h order by y, n`,
      [years],
    )
    await query(`insert into public.shepherds (kid_id, helper_id) select distinct on (subject) subject, (detail ->> 'menjadi_id')::uuid from public.audit_log where action = 'gembala_diubah' order by subject, at desc on conflict do nothing`)
    // Dua laporan kartu hilang atau rusak setiap minggu, dan delapan batch setahun.
    await query(
      `with batches as (
         insert into public.card_batches (number, created_at, printed_at)
         select (select coalesce(max(number), 0) from public.card_batches) + i, d, d + interval '7 days'
         from generate_series(1, 8 * $1) i cross join lateral (select timestamptz '2026-12-20 12:00+07' - make_interval(days => 45 * (8 * $1 - i)) as d) x
         returning id, created_at
       )
       insert into public.card_payments (kid_id, reason, fee, paid_on, paid_with, recorded_at, recorded_role, batch_id)
       select k.id, case when i % 3 = 0 then 'rusak' else 'hilang' end, 20000, d, case when i % 2 = 0 then 'cash' else 'transfer' end, (d + time '10:00') at time zone 'Asia/Jakarta', 'pembina',
         (select b.id from batches b where b.created_at > d order by b.created_at limit 1)
       from generate_series(0, 104 * $1 - 1) i cross join lateral (select date '2026-12-20' - 7 * (i / 2) as d) w
       join (select id, row_number() over (order by id) - 1 as n, count(*) over () as total from public.kids) k on k.n = i % k.total`,
      [years],
    )
  }
  await query('analyze')
}
