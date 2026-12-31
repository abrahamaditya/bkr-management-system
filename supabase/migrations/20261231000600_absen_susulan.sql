-- AB-15: anak yang hadir tetapi belum sempat diabsen bisa dicatat setelah absennya ditutup.
-- p_late harus diminta, jadi scan biasa yang terlambat sampai tetap ditolak seperti AB-1.

create function private.is_closed(p_date date, p_time time, p_at timestamptz) returns boolean
language sql stable set search_path = ''
as $$ select p_at >= ((p_date + p_time) at time zone 'Asia/Jakarta') + interval '105 minutes' $$;
revoke all on function private.is_closed(date, time, timestamptz) from public, anon, authenticated;

drop function public.record_attendance(uuid, text, text, integer);
create function public.record_attendance(p_service_id uuid, p_kid_id text, p_method text, p_seconds_ago integer default 0, p_late boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
  v_at timestamptz;
  v_existing timestamptz;
begin
  perform private.require_staff();
  if p_seconds_ago is null or p_seconds_ago not between 0 and 604800 then
    raise exception 'waktu_absen_tidak_valid' using errcode = '22023';
  end if;
  -- AB-6
  if p_method = 'Scan QR' and private.branch() = 'arcadia' then
    raise exception 'scan_tidak_tersedia' using errcode = '22023';
  end if;
  v_at := private.clock() - make_interval(secs => p_seconds_ago);

  select * into v_service from public.services where id = p_service_id for share;
  if not found then
    return jsonb_build_object('result', 'unknown_service');
  end if;
  if not exists (select 1 from public.kids where id = p_kid_id) then
    return jsonb_build_object('result', 'unknown_kid');
  end if;
  perform 1 from public.periods where name = v_service.period for share;
  if private.is_locked(v_service.period) then
    return jsonb_build_object('result', 'locked');
  end if;

  select attended_at into v_existing from public.attendance where service_id = p_service_id and kid_id = p_kid_id;
  if found then
    return jsonb_build_object('result', 'already', 'attended_at', v_existing);
  end if;
  if not private.is_open(v_service.service_date, v_service.start_time, v_at)
    and not (coalesce(p_late, false) and private.is_closed(v_service.service_date, v_service.start_time, v_at)) then
    return jsonb_build_object('result', 'closed');
  end if;

  insert into public.attendance (service_id, kid_id, method, attended_at, created_by)
  values (p_service_id, p_kid_id, p_method, v_at, (select auth.uid()))
  on conflict on constraint attendance_once do nothing;
  if not found then
    -- HP lain lebih dulu menyimpan anak yang sama.
    select attended_at into v_existing from public.attendance where service_id = p_service_id and kid_id = p_kid_id;
    return jsonb_build_object('result', 'already', 'attended_at', v_existing);
  end if;

  perform private.add_points(array[p_kid_id], v_service.period, private.attendance_category(v_service.name), 10);
  return jsonb_build_object('result', 'recorded', 'attended_at', v_at);
end $$;
revoke all on function public.record_attendance(uuid, text, text, integer, boolean) from public, anon;
grant execute on function public.record_attendance(uuid, text, text, integer, boolean) to authenticated;

-- LP-15: jam mulai ikut di setiap tanggal, supaya ibadah yang jamnya pernah pindah tidak salah dibaca.
create or replace function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    select * from private.reported_services(p_scope, p_from, p_to, p_names)
  ), present as (
    -- Kegiatan tanpa absen tetap punya satu baris, dengan kid_id kosong.
    select s.id as service_id, s.name, s.service_date, s.start_time, a.kid_id, a.method
    from services s left join public.attendance a on a.service_id = s.id
  ), days as (
    select service_date, count(distinct kid_id) as kids from present group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids
    from present group by date_trunc('week', service_date::timestamp)
  ), dates as (
    -- Kalau di satu tanggal ada dua, yang ditulis jam yang anaknya paling banyak.
    select name, service_date, count(kid_id) as attendance, mode() within group (order by start_time) as start_time
    from present group by name, service_date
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
        'dates', (select jsonb_agg(jsonb_build_array(d.service_date, d.attendance, to_char(d.start_time, 'HH24:MI')) order by d.service_date) from dates d where d.name = names.name)
      ) order by attendance::numeric / held desc, name), '[]'::jsonb) from names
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
