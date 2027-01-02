-- KG-13: kegiatan di Modernland yang ibadahnya digabung ke kegiatan lain di tanggal yang sama.
-- Hanya Super Admin yang bisa menggabungkan atau melepasnya. Laporan ibadah keduanya tetap terpisah.

alter table public.services
  add column merged_into uuid references public.services (id) on delete set null,
  add constraint services_not_merged_self check (merged_into is distinct from id);
create index services_by_merged_into on public.services (merged_into) where merged_into is not null;
grant update (merged_into) on public.services to authenticated;

create function private.services_merge_before() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_target public.services;
  v_changed boolean := (tg_op = 'INSERT' and new.merged_into is not null)
    or (tg_op = 'UPDATE' and new.merged_into is distinct from old.merged_into);
begin
  -- Tanggal kegiatan dipindah tanpa mengubah tujuan gabung: status digabungnya otomatis lepas.
  if tg_op = 'UPDATE' and new.service_date <> old.service_date
    and new.merged_into is not null and new.merged_into = old.merged_into then
    new.merged_into := null;
    v_changed := false;
  end if;

  if v_changed then
    if private.branch() <> 'mdl' then
      raise exception 'gabung_kegiatan_tidak_tersedia' using errcode = '22023';
    end if;
    if current_user = 'authenticated' or (select auth.uid()) is not null then
      perform private.only_superadmin();
    end if;
    if new.merged_into is not null then
      select * into v_target from public.services where id = new.merged_into for share;
      if not found then
        raise exception 'sudah_tidak_ada' using errcode = '22023';
      end if;
      if v_target.service_date <> new.service_date then
        raise exception 'gabung_beda_tanggal' using errcode = '22023';
      end if;
      if v_target.merged_into is not null
        or (tg_op = 'UPDATE' and exists (select 1 from public.services where merged_into = new.id)) then
        raise exception 'tujuan_juga_digabung' using errcode = '22023';
      end if;
      if tg_op = 'UPDATE' and exists (select 1 from public.attendance where service_id = old.id)
        and exists (select 1 from public.service_reports where service_id in (old.id, new.merged_into) and status = 'ditandatangani') then
        raise exception 'laporan_sudah_ditandatangani' using errcode = '22023';
      end if;
    end if;
  end if;

  if new.merged_into is not null then
    new.attendance_incomplete := false;
  end if;
  return new;
end $$;
revoke all on function private.services_merge_before() from public, anon, authenticated;
create trigger services_merge_before before insert or update on public.services
for each row execute function private.services_merge_before();

create function private.services_merge_after() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_target_name text;
  v_dup integer := 0;
  v_moved integer := 0;
begin
  -- Kalau kegiatan tujuan dipindah ke tanggal lain, kegiatan yang menunjuk ke sini otomatis lepas.
  if tg_op = 'UPDATE' and new.service_date <> old.service_date then
    update public.services set merged_into = null where merged_into = new.id and service_date <> new.service_date;
  end if;

  if new.merged_into is not null and (tg_op = 'INSERT' or new.merged_into is distinct from old.merged_into) then
    -- Anak yang sudah tercatat di keduanya memakai jam absen paling awal (PD-2).
    update public.attendance t
    set attended_at = s.attended_at, method = s.method
    from public.attendance s
    where s.service_id = new.id and t.service_id = new.merged_into and t.kid_id = s.kid_id and s.attended_at < t.attended_at;

    delete from public.attendance s
    using public.attendance t
    where s.service_id = new.id and t.service_id = new.merged_into and t.kid_id = s.kid_id;
    get diagnostics v_dup = row_count;

    update public.attendance set service_id = new.merged_into where service_id = new.id;
    get diagnostics v_moved = row_count;

    select name into v_target_name from public.services where id = new.merged_into;
    perform private.log('kegiatan_digabung', new.id::text, jsonb_build_object(
      'nama', new.name, 'tanggal', new.service_date, 'jam', new.start_time,
      'ke', new.merged_into, 'ke_nama', v_target_name, 'dipindah', v_moved, 'dobel', v_dup));
  elsif tg_op = 'UPDATE' and old.merged_into is not null and new.merged_into is null then
    perform private.log('gabung_kegiatan_dilepas', new.id::text, jsonb_build_object(
      'nama', new.name, 'tanggal', new.service_date, 'jam', new.start_time));
  end if;
  return null;
end $$;
revoke all on function private.services_merge_after() from public, anon, authenticated;
create trigger services_merge_after after insert or update on public.services
for each row execute function private.services_merge_after();

-- JD-12: kegiatan yang sudah ditandai digabung tidak diubah atau dihapus lagi oleh sinkronisasi jadwal.
create or replace function private.follows_roster(s public.services) returns boolean
language sql stable set search_path = ''
as $$
  select s.service_date >= private.today() and private.can_move(s) and s.merged_into is null
    and not exists (select 1 from public.service_reports where service_id = s.id)
$$;

create or replace function private.service_json(s public.services, p_locked boolean, p_present bigint) returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'), 'scope', s.scope,
    'locked', p_locked, 'present', p_present, 'incomplete', s.attendance_incomplete,
    'scheduled', s.roster_block is not null and s.service_date >= private.today(),
    'merged_into', (
      select jsonb_build_object('id', t.id, 'name', t.name, 'time', to_char(t.start_time, 'HH24:MI'))
      from public.services t where t.id = s.merged_into
    )
  )
$$;

-- KG-13: kegiatan yang sedang digabung menolak absen baru, supaya kehadiran terkumpul di kegiatan tujuan.
create or replace function public.record_attendance(p_service_id uuid, p_kid_id text, p_method text, p_seconds_ago integer default 0, p_late boolean default false)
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
  if v_service.merged_into is not null then
    return jsonb_build_object('result', 'closed');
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
    select attended_at into v_existing from public.attendance where service_id = p_service_id and kid_id = p_kid_id;
    return jsonb_build_object('result', 'already', 'attended_at', v_existing);
  end if;

  perform private.add_points(array[p_kid_id], v_service.period, private.attendance_category(v_service.name), 10);
  return jsonb_build_object('result', 'recorded', 'attended_at', v_at);
end $$;

-- LP-16 dan LP-18: tanggal yang semua ibadah terpilihnya tidak lengkap atau digabung tidak dihitung sebagai hari mangkir.
create or replace function private.kid_days(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns table (kid_id text, present integer, possible integer)
language sql stable set search_path = ''
as $$
  with services as materialized (
    select id, service_date, bool_and(attendance_incomplete or merged_into is not null) over (partition by service_date) as missing
    from private.reported_services(p_scope, p_from, p_to, p_names)
  ), dates as (
    select array_agg(distinct service_date) as list from services where not missing
  ), present as (
    select d.kid_id, count(*) as days, count(*) filter (where d.missing or d.day < (k.created_at at time zone 'Asia/Jakarta')::date) as extra
    from (
      select distinct a.kid_id, s.service_date as day, s.missing from services s join public.attendance a on a.service_id = s.id
    ) d join public.kids k on k.id = d.kid_id
    group by d.kid_id
  )
  select k.id, coalesce(p.days, 0)::int,
    (coalesce(cardinality(d.list) - width_bucket((k.created_at at time zone 'Asia/Jakarta')::date - 1, d.list), 0) + coalesce(p.extra, 0))::int
  from public.kids k cross join dates d left join present p on p.kid_id = k.id
$$;

create or replace function public.kid_detail(p_kid_id text, p_scope text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'kid', to_jsonb(k) - 'request_id' || jsonb_build_object('completeness', private.completeness(k)),
    'points', (select to_jsonb(p) - 'kid_id' - 'period' from public.kid_points p where p.kid_id = k.id and p.period = p_scope),
    'attended', (
      select count(*) from public.attendance a join public.services s on s.id = a.service_id
      where a.kid_id = k.id and s.scope = p_scope
    ),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('date', d.service_date, 'attended', d.attended) order by d.service_date), '[]'::jsonb)
      from (
        select s.service_date, coalesce(jsonb_agg(jsonb_build_object(
          'service_id', s.id, 'name', s.name, 'time', to_char(s.start_time, 'HH24:MI'), 'attended_at', a.attended_at, 'method', a.method
        ) order by s.start_time) filter (where a.id is not null), '[]'::jsonb) as attended,
        bool_and(s.attendance_incomplete or s.merged_into is not null) as missing
        from public.services s
        left join public.attendance a on a.service_id = s.id and a.kid_id = k.id
        where s.scope = p_scope and s.service_date <= private.today()
        group by s.service_date
      ) d
      where d.attended <> '[]'::jsonb or not d.missing and d.service_date >= (k.created_at at time zone 'Asia/Jakarta')::date
    )
  )
  from public.kids k where k.id = p_kid_id
$$;

create or replace function public.follow_up(p_scope text) returns jsonb
language sql stable set search_path = ''
as $$
  with seen as (
    select a.kid_id, max(s.service_date) as last, bool_or(s.scope = p_scope) as in_scope
    from public.attendance a join public.services s on s.id = a.service_id group by a.kid_id
  ), rows as (
    select k.name, k.card_printed and not k.card_delivered as card, d.present, d.possible, coalesce(s.in_scope, false) as came,
      jsonb_build_object(
        'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'parent_name', k.parent_name, 'mobile', k.mobile,
        'present', d.present, 'possible', d.possible, 'last', s.last, 'batch', c.number
      ) as kid
    from public.kids k join private.kid_days(p_scope) d on d.kid_id = k.id left join seen s on s.kid_id = k.id
      left join private.current_cards() c on c.kid_id = k.id
  )
  select jsonb_build_object(
    'through', (select max(service_date) from private.reported_services(p_scope) where merged_into is null),
    'days', (select count(distinct service_date) from private.reported_services(p_scope) where not attendance_incomplete and merged_into is null),
    'never', coalesce(jsonb_agg(kid order by lower(name)) filter (where not came and possible > 0), '[]'::jsonb),
    'rare', coalesce(jsonb_agg(kid order by present::numeric / nullif(possible, 0), lower(name)) filter (where came and present * 2 < possible), '[]'::jsonb),
    'cards', coalesce(jsonb_agg(kid order by lower(name)) filter (where card), '[]'::jsonb)
  )
  from rows
$$;

-- LP-18: kegiatan yang digabung tidak dihitung di kali diadakan, rata-rata, dan grafik tren, melainkan dicantumkan di merged.
create or replace function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    select s.*, coalesce(s.service_date < private.counted_from(s.name), false) as early,
      (select t.name from public.services t where t.id = s.merged_into) as into_name
    from private.reported_services(p_scope, p_from, p_to, p_names) s
  ), present as (
    select s.id as service_id, s.name, s.service_date, s.start_time,
      s.attendance_incomplete as incomplete, s.merged_into is not null as merged, s.into_name, s.early,
      a.kid_id, a.method
    from services s left join public.attendance a on a.service_id = s.id
  ), active_days as (
    select service_date, count(distinct kid_id) as kids, bool_and(incomplete) as missing
    from present where not merged group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids, bool_and(incomplete) as missing
    from present where not merged group by date_trunc('week', service_date::timestamp)
  ), dates as (
    select name, service_date, count(kid_id) as attendance, mode() within group (order by start_time) as start_time
    from present where not incomplete and not merged and not early group by name, service_date
  ), gaps as (
    select name, service_date, start_time, count(kid_id) as attendance
    from present where incomplete and not merged and not early group by service_id, name, service_date, start_time
  ), combined as (
    select name, service_date, start_time, into_name
    from present where merged and not early group by service_id, name, service_date, start_time, into_name
  ), names as (
    select name,
      count(distinct service_id) filter (where not merged) as held,
      count(kid_id) filter (where not merged) as attendance,
      round(count(kid_id) filter (where not incomplete and not merged)::numeric / nullif(count(distinct service_id) filter (where not incomplete and not merged), 0), 1) as average
    from present where not early group by name
  ), months as (
    select m::date as month from generate_series(
      (select date_trunc('month', min(service_date)::timestamp) from active_days),
      (select date_trunc('month', max(service_date)::timestamp) from active_days),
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
    'through', (select max(service_date) from active_days),
    'services', (select count(*) from services where merged_into is null),
    'days', (select count(*) from active_days),
    'attendance', (select count(kid_id) from present where not merged),
    'scans', (select count(*) from present where not merged and method = 'Scan QR'),
    'kids', (select count(distinct kid_id) from present where not merged),
    'average', (select coalesce(round(avg(kids) filter (where not missing), 1), 0) from active_days),
    'new_kids', (select coalesce(sum(kids), 0) from registered),
    'service_average', (select round(count(kid_id) filter (where not incomplete and not merged)::numeric / nullif(count(distinct service_id) filter (where not incomplete and not merged), 0), 1) from present),
    'counted_from', (
      select coalesce(jsonb_agg(distinct jsonb_build_array(name, private.counted_from(name))), '[]'::jsonb)
      from private.every_service(p_scope, p_from, p_to, p_names) where service_date < private.counted_from(name)
    ),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('first', first, 'last', last, 'kids', kids, 'missing', missing) order by first), '[]'::jsonb) from weeks),
    'by_name', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'held', held, 'attendance', attendance, 'average', average,
        'dates', (select coalesce(jsonb_agg(jsonb_build_array(d.service_date, d.attendance, to_char(d.start_time, 'HH24:MI')) order by d.service_date), '[]'::jsonb) from dates d where d.name = names.name),
        'incomplete', (select coalesce(jsonb_agg(jsonb_build_array(g.service_date, g.attendance, to_char(g.start_time, 'HH24:MI')) order by g.service_date, g.start_time), '[]'::jsonb) from gaps g where g.name = names.name),
        'merged', (select coalesce(jsonb_agg(jsonb_build_array(c.service_date, to_char(c.start_time, 'HH24:MI'), c.into_name) order by c.service_date, c.start_time), '[]'::jsonb) from combined c where c.name = names.name)
      ) order by average desc nulls last, held desc, name), '[]'::jsonb) from names
    ),
    'registered', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'kids', kids) order by month), '[]'::jsonb) from registered),
    'times', (select coalesce(jsonb_agg(jsonb_build_array(kid_id, times) order by times desc, kid_id), '[]'::jsonb)
      from (select kid_id, count(*) as times from present where not merged and kid_id is not null group by kid_id) t),
    'former', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'birth_date', birth_date) order by lower(name), id), '[]'::jsonb)
      from public.former_kids where id in (select kid_id from present where not merged)),
    'helpers', case when p_names is null then '[]'::jsonb else private.served_helpers(p_scope, p_from, p_to, p_names) end
  )
$$;
