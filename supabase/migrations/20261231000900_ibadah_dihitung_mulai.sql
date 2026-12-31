-- LP-17: Ibadah Reguler IV di Modernland dihitung mulai 31 Mei 2026, sejak jam ibadahnya berubah menjadi enam.
-- Absen sebelum itu tetap tersimpan, dan tetap ikut di hitungan yang mencakup semua ibadah.
create function private.counted_from(p_name text) returns date
language sql stable security definer set search_path = ''
as $$
  select date '2026-05-31' where private.branch() = 'mdl' and p_name = 'Ibadah Reguler IV'
$$;

-- Semua kegiatan yang sudah bisa dilaporkan (LP-2), tanpa melihat LP-17.
create function private.every_service(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns setof public.services
language sql stable set search_path = ''
as $$
  select s.* from public.services s
  where (p_scope is null or s.scope = p_scope)
    and (p_from is null or s.service_date >= p_from)
    and (p_to is null or s.service_date <= p_to)
    and (p_names is null or s.name = any (p_names))
    and not exists (
      select 1 from public.services o
      where (p_scope is null or o.scope = p_scope) and o.service_date = s.service_date
        and private.clock() < (o.service_date + o.start_time) at time zone 'Asia/Jakarta' + interval '105 minutes'
    )
$$;

-- Yang dipilih menurut nama hanya sejak tanggal mulainya.
create or replace function private.reported_services(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns setof public.services
language sql stable set search_path = ''
as $$
  select s.* from private.every_service(p_scope, p_from, p_to, p_names) s
  where p_names is null or s.service_date >= coalesce(private.counted_from(s.name), s.service_date)
$$;

-- by_name hanya memuat yang sejak tanggal mulainya. Angka lainnya tetap dari semua kegiatan.
create or replace function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    -- early: sebelum tanggal mulainya.
    select s.*, coalesce(s.service_date < private.counted_from(s.name), false) as early
    from private.reported_services(p_scope, p_from, p_to, p_names) s
  ), present as (
    -- Kegiatan tanpa absen tetap punya satu baris, dengan kid_id kosong.
    select s.id as service_id, s.name, s.service_date, s.start_time, s.attendance_incomplete as incomplete, s.early, a.kid_id, a.method
    from services s left join public.attendance a on a.service_id = s.id
  ), days as (
    select service_date, count(distinct kid_id) as kids, bool_and(incomplete) as missing from present group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids, bool_and(incomplete) as missing
    from present group by date_trunc('week', service_date::timestamp)
  ), dates as (
    -- Kalau di satu tanggal ada dua, yang ditulis jam yang anaknya paling banyak.
    select name, service_date, count(kid_id) as attendance, mode() within group (order by start_time) as start_time
    from present where not incomplete and not early group by name, service_date
  ), gaps as (
    select name, service_date, start_time, count(kid_id) as attendance from present where incomplete and not early group by service_id, name, service_date, start_time
  ), names as (
    select name, count(distinct service_id) as held, count(kid_id) as attendance,
      round(count(kid_id) filter (where not incomplete)::numeric / nullif(count(distinct service_id) filter (where not incomplete), 0), 1) as average
    from present where not early group by name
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
    'average', (select coalesce(round(avg(kids) filter (where not missing), 1), 0) from days),
    'new_kids', (select coalesce(sum(kids), 0) from registered),
    -- Rata-rata per ibadah dari semua kegiatan, termasuk yang tidak masuk by_name.
    'service_average', (select round(count(kid_id) filter (where not incomplete)::numeric / nullif(count(distinct service_id) filter (where not incomplete), 0), 1) from present),
    'counted_from', (
      select coalesce(jsonb_agg(distinct jsonb_build_array(name, private.counted_from(name))), '[]'::jsonb)
      from private.every_service(p_scope, p_from, p_to, p_names) where service_date < private.counted_from(name)
    ),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('first', first, 'last', last, 'kids', kids, 'missing', missing) order by first), '[]'::jsonb) from weeks),
    'by_name', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'held', held, 'attendance', attendance, 'average', average,
        'dates', (select coalesce(jsonb_agg(jsonb_build_array(d.service_date, d.attendance, to_char(d.start_time, 'HH24:MI')) order by d.service_date), '[]'::jsonb) from dates d where d.name = names.name),
        'incomplete', (select coalesce(jsonb_agg(jsonb_build_array(g.service_date, g.attendance, to_char(g.start_time, 'HH24:MI')) order by g.service_date, g.start_time), '[]'::jsonb) from gaps g where g.name = names.name)
      ) order by average desc nulls last, name), '[]'::jsonb) from names
    ),
    'registered', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'kids', kids) order by month), '[]'::jsonb) from registered),
    'times', (select coalesce(jsonb_agg(jsonb_build_array(kid_id, times) order by times desc, kid_id), '[]'::jsonb)
      from (select kid_id, count(*) as times from present where kid_id is not null group by kid_id) t),
    'former', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'birth_date', birth_date) order by lower(name), id), '[]'::jsonb)
      from public.former_kids where id in (select kid_id from present)),
    -- Hanya untuk satu ibadah atau ibadah khusus.
    'helpers', case when p_names is null then '[]'::jsonb else private.served_helpers(p_scope, p_from, p_to, p_names) end
  )
$$;

revoke all on function private.counted_from(text), private.every_service(text, date, date, text[]) from public, anon;
grant execute on function private.counted_from(text), private.every_service(text, date, date, text[]) to authenticated;
