-- KG-11: ibadah yang absennya tidak semua tercatat diberi tanda, supaya jumlahnya tidak dibaca sebagai jumlah anak yang datang.
alter table public.services add column attendance_incomplete boolean not null default false;
grant update (attendance_incomplete) on public.services to authenticated;

-- Tandanya hanya untuk kegiatan yang absennya sudah ditutup. Kalau tanggalnya dipindah ke depan, tandanya gugur.
create function private.services_mark_incomplete() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.attendance_incomplete := new.attendance_incomplete and private.is_closed(new.service_date, new.start_time, private.clock());
  if tg_op = 'UPDATE' and new.attendance_incomplete <> old.attendance_incomplete then
    perform private.log('kehadiran_ditandai', new.id::text, jsonb_build_object(
      'nama', new.name, 'tanggal', new.service_date, 'jam', new.start_time, 'tidak_lengkap', new.attendance_incomplete));
  end if;
  return new;
end $$;
revoke all on function private.services_mark_incomplete() from public, anon, authenticated;
create trigger services_mark_incomplete before insert or update on public.services
for each row when (new.attendance_incomplete) execute function private.services_mark_incomplete();
create trigger services_unmark_incomplete before update on public.services
for each row when (old.attendance_incomplete and not new.attendance_incomplete) execute function private.services_mark_incomplete();

create or replace function private.service_json(s public.services, p_locked boolean, p_present bigint) returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'), 'scope', s.scope,
    'locked', p_locked, 'present', p_present, 'incomplete', s.attendance_incomplete
  )
$$;

-- LP-16: tanggal yang semua ibadahnya bertanda tidak dihitung sebagai hari anak tidak hadir (LP-3).
create or replace function private.kid_days(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns table (kid_id text, present integer, possible integer)
language sql stable set search_path = ''
as $$
  with services as materialized (
    select id, service_date, bool_and(attendance_incomplete) over (partition by service_date) as missing
    from private.reported_services(p_scope, p_from, p_to, p_names)
  ), dates as (
    select array_agg(distinct service_date) as list from services where not missing
  ), present as (
    -- extra: hari ia hadir yang tidak ada di hitungan di bawah.
    select d.kid_id, count(*) as days, count(*) filter (where d.missing or d.day < (k.created_at at time zone 'Asia/Jakarta')::date) as extra
    from (
      select distinct a.kid_id, s.service_date as day, s.missing from services s join public.attendance a on a.service_id = s.id
    ) d join public.kids k on k.id = d.kid_id
    group by d.kid_id
  )
  select k.id, coalesce(p.days, 0)::int,
    -- width_bucket: berapa tanggal ibadah yang lebih awal dari tanggal daftarnya. dates.list sudah urut.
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
        ) order by s.start_time) filter (where a.id is not null), '[]'::jsonb) as attended, bool_and(s.attendance_incomplete) as missing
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
    'through', (select max(service_date) from private.reported_services(p_scope)),
    'days', (select count(distinct service_date) from private.reported_services(p_scope) where not attendance_incomplete),
    'never', coalesce(jsonb_agg(kid order by lower(name)) filter (where not came and possible > 0), '[]'::jsonb),
    'rare', coalesce(jsonb_agg(kid order by present::numeric / nullif(possible, 0), lower(name)) filter (where came and present * 2 < possible), '[]'::jsonb),
    'cards', coalesce(jsonb_agg(kid order by lower(name)) filter (where card), '[]'::jsonb)
  )
  from rows
$$;

-- average hanya dari ibadah yang kehadirannya lengkap. incomplete: tanggal, jumlah yang tercatat, dan jamnya.
create or replace function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    select * from private.reported_services(p_scope, p_from, p_to, p_names)
  ), present as (
    -- Kegiatan tanpa absen tetap punya satu baris, dengan kid_id kosong.
    select s.id as service_id, s.name, s.service_date, s.start_time, s.attendance_incomplete as incomplete, a.kid_id, a.method
    from services s left join public.attendance a on a.service_id = s.id
  ), days as (
    select service_date, count(distinct kid_id) as kids, bool_and(incomplete) as missing from present group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids, bool_and(incomplete) as missing
    from present group by date_trunc('week', service_date::timestamp)
  ), dates as (
    -- Kalau di satu tanggal ada dua, yang ditulis jam yang anaknya paling banyak.
    select name, service_date, count(kid_id) as attendance, mode() within group (order by start_time) as start_time
    from present where not incomplete group by name, service_date
  ), gaps as (
    select name, service_date, start_time, count(kid_id) as attendance from present where incomplete group by service_id, name, service_date, start_time
  ), names as (
    select name, count(distinct service_id) as held, count(kid_id) as attendance,
      round(count(kid_id) filter (where not incomplete)::numeric / nullif(count(distinct service_id) filter (where not incomplete), 0), 1) as average
    from present group by name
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
