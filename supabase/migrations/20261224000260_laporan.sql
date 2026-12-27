-- Laporan dan Follow Up. Dihitung di sini supaya HP hanya menerima ringkasannya.

-- LP-1 dan LP-4. Tanpa p_from dan p_to, seluruh periode atau tahun.
create function public.attendance_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  with services as (
    select * from private.reported_services(p_scope, p_from, p_to, p_names)
  ), present as (
    -- Kegiatan tanpa absen tetap punya satu baris, dengan kid_id kosong.
    select s.id as service_id, s.name, s.service_date, a.kid_id
    from services s left join public.attendance a on a.service_id = s.id
  ), days as (
    select service_date, count(distinct kid_id) as kids from present group by service_date
  ), weeks as (
    select min(service_date) as first, max(service_date) as last, count(distinct kid_id) as kids
    from present group by date_trunc('week', service_date::timestamp)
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
    'kids', (select count(distinct kid_id) from present),
    'average', (select coalesce(round(avg(kids), 1), 0) from days),
    'new_kids', (select coalesce(sum(kids), 0) from registered),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('first', first, 'last', last, 'kids', kids) order by first), '[]'::jsonb) from weeks),
    'by_name', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'held', held, 'attendance', attendance, 'average', round(attendance::numeric / held, 1)
      ) order by attendance::numeric / held desc, name), '[]'::jsonb) from names
    ),
    'registered', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'kids', kids) order by month), '[]'::jsonb) from registered)
  )
$$;

-- Hanya diambil saat laporan diunduh.
create function public.kid_days_report(p_scope text, p_from date default null, p_to date default null, p_names text[] default null) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', kid_id, 'present', present, 'possible', possible)), '[]'::jsonb)
  from private.kid_days(p_scope, p_from, p_to, p_names)
$$;

create function public.points_report(p_period text) returns jsonb
language sql stable set search_path = ''
as $$
  with rows as (
    select k.group_name, p.gemar, coalesce(p.total, 0) as total, coalesce(p.kehadiran, 0) as kehadiran, coalesce(p.menara_doa, 0) as menara_doa,
      coalesce(p.hafalan, 0) as hafalan, coalesce(p.jiwa_baru, 0) as jiwa_baru, coalesce(p.aktivitas, 0) as aktivitas
    from public.kids k left join public.kid_points p on p.kid_id = k.id and p.period = p_period
  )
  select jsonb_build_object(
    'total', coalesce(sum(total), 0),
    'kids', count(*) filter (where total > 0),
    'categories', jsonb_build_object(
      'kehadiran', coalesce(sum(kehadiran), 0), 'menara_doa', coalesce(sum(menara_doa), 0), 'hafalan', coalesce(sum(hafalan), 0),
      'jiwa_baru', coalesce(sum(jiwa_baru), 0), 'aktivitas', coalesce(sum(aktivitas), 0),
      'gemar', coalesce(sum(total - kehadiran - menara_doa - hafalan - jiwa_baru - aktivitas), 0)
    ),
    'gemar', (select coalesce(jsonb_agg(jsonb_build_object('value', gemar, 'kids', kids)), '[]'::jsonb)
      from (select gemar, count(*) as kids from rows group by gemar) g),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('name', group_name, 'kids', kids, 'average', average)), '[]'::jsonb)
      from (select group_name, count(*) as kids, round(avg(total)) as average from rows group by group_name) g)
  )
  from rows
$$;

-- FU-1 sampai FU-3. Nomor HP hanya dikirim untuk anak yang ada di daftar ini.
create function public.follow_up(p_scope text) returns jsonb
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
    'days', (select count(distinct service_date) from private.reported_services(p_scope)),
    'never', coalesce(jsonb_agg(kid order by lower(name)) filter (where not came and possible > 0), '[]'::jsonb),
    'rare', coalesce(jsonb_agg(kid order by present::numeric / nullif(possible, 0), lower(name)) filter (where came and present * 2 < possible), '[]'::jsonb),
    'cards', coalesce(jsonb_agg(kid order by lower(name)) filter (where card), '[]'::jsonb)
  )
  from rows
$$;
