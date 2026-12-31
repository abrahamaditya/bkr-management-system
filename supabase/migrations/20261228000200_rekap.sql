-- Rekap Semua Ibadah, Per Ibadah, dan Ibadah Khusus (LP-8 sampai LP-11).

-- LP-11: siapa yang melayani, dari laporan ibadah yang sudah ditandatangani. Kalau belum ada, dari jadwal yang sudah terbit (JD-11).
-- Tabel laporan ibadah tidak dibuka untuk akun mana pun, jadi hanya nama, jumlah, dan tugasnya yang keluar dari sini.
create function private.served_helpers(p_scope text, p_from date, p_to date, p_names text[]) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with held as (
    select s.id, s.service_date, private.report_block(s) as block, r.content
    from private.reported_services(p_scope, p_from, p_to, p_names) s
      left join public.service_reports r on r.service_id = s.id and r.status = 'ditandatangani'
    where private.is_staff()
  ), served as (
    select h.id as service_id, (p ->> 'id')::uuid as helper_id, t ->> 'name' as task
    from held h, jsonb_array_elements(h.content -> 'tasks') t, jsonb_array_elements(t -> 'served') p
    where p ->> 'id' is not null
    union
    select h.id, e.helper_id, r.name
    from held h join public.roster_rows r on r.block_id = h.block
      join public.roster_entries e on e.row_id = r.id and e.day = h.service_date
    where h.content is null and e.helper_id is not null and private.is_published(h.service_date)
  ), tasks as (
    -- WL 1 dan WL 2 adalah tugas yang sama.
    select helper_id, regexp_replace(task, '\s+\d+$', '') as task, count(distinct service_id) as times from served group by 1, 2
  ), totals as (
    select helper_id, count(distinct service_id) as times from served group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', h.id, 'name', h.name, 'times', n.times,
      'tasks', (select jsonb_agg(t.task order by t.times desc, t.task) from tasks t where t.helper_id = h.id)
    ) order by n.times desc, lower(h.name)), '[]'::jsonb)
  from totals n join public.helpers h on h.id = n.helper_id
$$;
revoke all on function private.served_helpers(text, date, date, text[]) from public, anon;
grant execute on function private.served_helpers(text, date, date, text[]) to authenticated;

-- Ditambah: scans (cara absen), times (kali hadir setiap anak, LP-9), dates di by_name (hadir per tanggal), dan helpers (LP-11).
create or replace function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    select * from private.reported_services(p_scope, p_from, p_to, p_names)
  ), present as (
    -- Kegiatan tanpa absen tetap punya satu baris, dengan kid_id kosong.
    select s.id as service_id, s.name, s.service_date, a.kid_id, a.method
    from services s left join public.attendance a on a.service_id = s.id
  ), days as (
    select service_date, count(distinct kid_id) as kids from present group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids
    from present group by date_trunc('week', service_date::timestamp)
  ), dates as (
    select name, service_date, count(kid_id) as attendance from present group by name, service_date
  ), names as (
    select name, count(distinct service_id) as held, count(kid_id) as attendance from present group by name
  ), months as (
    select m::date as month from generate_series(
      (select date_trunc('month', min(service_date)::timestamp) from days),
      (select date_trunc('month', max(service_date)::timestamp) from days),
      interval '1 month') m
  ), registered as (
    select m.month, count(k.id) as kids
    from months m left join public.kids k on date_trunc('month', k.created_at at time zone 'Asia/Jakarta')::date = m.month
      and (p_from is null or (k.created_at at time zone 'Asia/Jakarta')::date >= p_from)
      and (p_to is null or (k.created_at at time zone 'Asia/Jakarta')::date <= p_to)
    group by m.month
  )
  select jsonb_build_object(
    'months', (
      select coalesce(jsonb_agg(month order by month desc), '[]'::jsonb)
      from (select distinct to_char(service_date, 'YYYY-MM') as month from private.reported_services(p_scope)) m
    ),
    'names', (select coalesce(jsonb_agg(distinct name order by name), '[]'::jsonb) from private.reported_services(p_scope)),
    'through', (select max(service_date) from days),
    'services', (select count(*) from services),
    'days', (select count(*) from days),
    'attendance', (select count(kid_id) from present),
    'scans', (select count(*) from present where method = 'Scan QR'),
    'kids', (select count(distinct kid_id) from present),
    'average', (select coalesce(round(avg(kids), 1), 0) from days),
    'new_kids', (select coalesce(sum(kids), 0) from registered),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('first', first, 'last', last, 'kids', kids) order by first), '[]'::jsonb) from weeks),
    'by_name', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'held', held, 'attendance', attendance, 'average', round(attendance::numeric / held, 1),
        'dates', (select jsonb_agg(jsonb_build_array(d.service_date, d.attendance) order by d.service_date) from dates d where d.name = names.name)
      ) order by attendance::numeric / held desc, name), '[]'::jsonb) from names
    ),
    'registered', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'kids', kids) order by month), '[]'::jsonb) from registered),
    'times', (select coalesce(jsonb_agg(jsonb_build_array(kid_id, times) order by times desc, kid_id), '[]'::jsonb)
      from (select kid_id, count(*) as times from present where kid_id is not null group by kid_id) t),
    -- Hanya untuk satu ibadah atau ibadah khusus.
    'helpers', case when p_names is null then '[]'::jsonb else private.served_helpers(p_scope, p_from, p_to, p_names) end
  )
$$;
