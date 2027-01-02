-- JD-7: izin bisa berlaku sehari penuh (block_id kosong) atau hanya untuk ibadah tertentu.

alter table public.helper_leaves drop constraint helper_leaves_pkey;
alter table public.helper_leaves
  add column id bigint generated always as identity primary key,
  add column block_id uuid references public.roster_blocks (id) on delete cascade;

create unique index helper_leaves_full_day on public.helper_leaves (helper_id, day) where block_id is null;
create unique index helper_leaves_per_block on public.helper_leaves (helper_id, day, block_id) where block_id is not null;

-- Helper: apakah pembina ini sedang izin pada tanggal dan ibadah tertentu (termasuk izin sehari penuh).
create function private.is_on_leave(p_helper_id uuid, p_day date, p_block_id uuid) returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.helper_leaves l
    where l.helper_id = p_helper_id
      and l.day = p_day
      and (l.block_id is null or l.block_id = p_block_id)
  )
$$;
revoke all on function private.is_on_leave(uuid, date, uuid) from public, anon;
grant execute on function private.is_on_leave(uuid, date, uuid) to authenticated;

-- Simpan izin sehari penuh (p_leaves) dan izin per ibadah (p_block_leaves: [{ helper_id, block_id }]).
drop function public.save_roster_day(date, text, text, uuid[]);
create function public.save_roster_day(
  p_day date,
  p_title text,
  p_dress_code text,
  p_leaves uuid[],
  p_block_leaves jsonb default '[]'::jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  insert into public.roster_days (day, title, dress_code)
  values (p_day, nullif(btrim(p_title), ''), nullif(btrim(p_dress_code), ''))
  on conflict (day) do update set title = excluded.title, dress_code = excluded.dress_code;

  delete from public.helper_leaves where day = p_day;

  insert into public.helper_leaves (helper_id, day, block_id)
  select distinct id, p_day, null::uuid
  from unnest(coalesce(p_leaves, '{}'::uuid[])) as id;

  -- Izin per ibadah hanya disimpan kalau pembina itu tidak sedang izin sehari penuh pada tanggal yang sama.
  insert into public.helper_leaves (helper_id, day, block_id)
  select distinct (item ->> 'helper_id')::uuid, p_day, (item ->> 'block_id')::uuid
  from jsonb_array_elements(coalesce(p_block_leaves, '[]'::jsonb)) as item
  where (item ->> 'helper_id') is not null
    and (item ->> 'block_id') is not null
    and not ((item ->> 'helper_id')::uuid = any (coalesce(p_leaves, '{}'::uuid[])))
    and exists (
      select 1 from public.roster_blocks b
      where b.id = (item ->> 'block_id')::uuid
        and not b.removed
        and (b.special_date = p_day or (b.special_date is null and private.is_regular_day(p_day)))
    );
end $$;
revoke all on function public.save_roster_day(date, text, text, uuid[], jsonb) from public, anon;
grant execute on function public.save_roster_day(date, text, text, uuid[], jsonb) to authenticated;

-- JD-5: salin hanya mengisi tugas yang kosong; pembina yang izin di ibadah tujuan (atau sehari penuh) dilewati.
create or replace function public.copy_roster_day(p_from date, p_to date, p_block_id uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_filled integer;
begin
  perform private.require_roster_editor();
  if p_from = p_to or not private.is_regular_day(p_from) or not private.is_regular_day(p_to) then
    raise exception 'tanggal_jadwal_tidak_cocok' using errcode = '22023';
  end if;
  with copied as (
    insert into public.roster_entries (row_id, day, helper_id, other_name)
    select e.row_id, p_to, e.helper_id, e.other_name
    from public.roster_entries e
    join public.roster_rows r on r.id = e.row_id and not r.removed
    join public.roster_blocks b on b.id = r.block_id and not b.removed and b.special_date is null
    left join public.helpers h on h.id = e.helper_id
    where e.day = p_from
      and (p_block_id is null or b.id = p_block_id)
      and private.block_time(b, p_to) is not null
      and coalesce(h.active, true)
      and (e.helper_id is null or not private.is_on_leave(e.helper_id, p_to, b.id))
      and not exists (select 1 from public.roster_entries t where t.row_id = e.row_id and t.day = p_to)
    order by e.id
    returning row_id
  )
  select count(distinct row_id) into v_filled from copied;
  return v_filled;
end $$;

-- JD-6: izin per ibadah pada tanggal yang berubah jadi hari khusus ikut pindah ke salinan bloknya.
create or replace function public.add_special_day(p_day date, p_title text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_block public.roster_blocks;
  v_row public.roster_rows;
  v_time time;
  v_new_block uuid;
  v_new_row uuid;
begin
  perform private.require_roster_editor();
  if nullif(btrim(p_title), '') is null then
    raise exception 'nama_hari_khusus_kosong' using errcode = '22023';
  end if;
  if private.is_special_day(p_day) then
    raise exception 'hari_khusus_sudah_ada';
  end if;
  for v_block in select * from public.roster_blocks where special_date is null and not removed loop
    v_time := private.block_time(v_block, p_day);
    insert into public.roster_blocks (name, start_time, team, special_date, position)
    values (v_block.name, coalesce(v_time, v_block.start_time), v_block.team, p_day, v_block.position) returning id into v_new_block;
    if v_time is null then
      insert into public.roster_times (block_id, day) values (v_new_block, p_day);
    end if;
    update public.services set roster_block = v_new_block where roster_block = v_block.id and service_date = p_day;
    update public.helper_leaves set block_id = v_new_block where block_id = v_block.id and day = p_day;
    for v_row in select * from public.roster_rows where block_id = v_block.id and not removed loop
      insert into public.roster_rows (block_id, section, name, note, duty, position)
      values (v_new_block, v_row.section, v_row.name, v_row.note, v_row.duty, v_row.position) returning id into v_new_row;
      update public.roster_entries set row_id = v_new_row where row_id = v_row.id and day = p_day;
    end loop;
  end loop;
  delete from public.roster_times t using public.roster_blocks b where b.id = t.block_id and b.special_date is null and t.day = p_day;
  insert into public.roster_days (day, title) values (p_day, btrim(p_title))
  on conflict (day) do update set title = excluded.title;
  perform private.sync_services();
end $$;

-- roster_month: leaves tetap array UUID izin sehari penuh (kompatibel), ditambah block_leaves untuk izin per ibadah.
create or replace function public.roster_month(p_month text) returns jsonb
language sql stable set search_path = ''
as $$
  with bounds as (
    select (p_month || '-01')::date as first, ((p_month || '-01')::date + interval '1 month - 1 day')::date as last
  ), days as (
    select d::date as day from bounds, generate_series(first, last, interval '1 day') d where extract(isodow from d) = 7
    union select special_date from public.roster_blocks, bounds where special_date between first and last
  ), entries as (
    select e.* from public.roster_entries e, bounds where e.day between first and last
  )
  select jsonb_build_object(
    'made', exists (select 1 from public.roster_months, bounds where month = first),
    'published_at', (select published_at from public.roster_publications, bounds where month = first),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'special', private.is_special_day(d.day), 'title', i.title, 'dress_code', i.dress_code,
        'leaves', (select coalesce(jsonb_agg(l.helper_id), '[]'::jsonb) from public.helper_leaves l where l.day = d.day and l.block_id is null),
        'block_leaves', (select coalesce(jsonb_agg(jsonb_build_object('helper_id', l.helper_id, 'block_id', l.block_id) order by l.id), '[]'::jsonb)
          from public.helper_leaves l where l.day = d.day and l.block_id is not null)
      ) order by d.day), '[]'::jsonb)
      from days d left join public.roster_days i on i.day = d.day),
    'blocks', (select coalesce(jsonb_agg(private.block_json(b, first, last) order by b.special_date nulls first, b.start_time, b.position), '[]'::jsonb)
      from public.roster_blocks b, bounds
      where b.special_date between first and last
        or (b.special_date is null and (not b.removed
          or exists (select 1 from entries e join public.roster_rows r on r.id = e.row_id where r.block_id = b.id)))),
    'times', (select coalesce(jsonb_agg(jsonb_build_object('block_id', block_id, 'day', day, 'time', to_char(start_time, 'HH24:MI')) order by day, block_id), '[]'::jsonb)
      from public.roster_times, bounds where day between first and last),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
      'row_id', row_id, 'day', day, 'helper_id', helper_id, 'other_name', other_name) order by id), '[]'::jsonb) from entries),
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'nickname', nickname, 'active', active, 'duties', to_jsonb(duties), 'teams', to_jsonb(teams)) order by lower(name)), '[]'::jsonb)
      from public.helpers)
  )
$$;

-- helper_detail: leaves tetap daftar tanggal (kompatibel), ditambah leave_items agar ibadahnya terlihat.
create or replace function public.helper_detail(p_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'helper', jsonb_build_object('id', h.id, 'name', h.name, 'nickname', h.nickname, 'mobile', h.mobile, 'birth_date', h.birth_date,
      'duties', to_jsonb(h.duties), 'teams', to_jsonb(h.teams), 'active', h.active, 'standing', h.standing),
    'faith', (select jsonb_build_object('kom', f.kom, 'baptized', f.baptized, 'cool', f.cool) from public.helper_faith f where f.helper_id = h.id),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', e.day, 'service', b.name, 'time', to_char(t.at, 'HH24:MI'), 'task', r.name, 'note', r.note) order by e.day, t.at, r.position), '[]'::jsonb)
      from public.roster_entries e
      join public.roster_rows r on r.id = e.row_id
      join public.roster_blocks b on b.id = r.block_id
      cross join lateral (select private.block_time(b, e.day) as at) t
      where e.helper_id = h.id and e.day >= private.today() and t.at is not null),
    'leaves', (select coalesce(jsonb_agg(distinct l.day order by l.day), '[]'::jsonb)
      from public.helper_leaves l where l.helper_id = h.id and l.day >= private.today()),
    'leave_items', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', l.day, 'block_id', l.block_id, 'service', b.name, 'time', case when b.id is not null then to_char(private.block_time(b, l.day), 'HH24:MI') end
      ) order by l.day, b.start_time nulls first), '[]'::jsonb)
      from public.helper_leaves l
      left join public.roster_blocks b on b.id = l.block_id
      where l.helper_id = h.id and l.day >= private.today())
  )
  from public.helpers h where h.id = p_id
$$;

-- my_roster: leave = izin sehari penuh, leave_services = nama ibadah yang diizinkan di tanggal itu.
create or replace function public.my_roster() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_helper uuid;
begin
  perform private.require_staff();
  if private.branch() <> 'mdl' then
    raise exception 'jadwal_tidak_tersedia' using errcode = '22023';
  end if;
  select helper_id into v_helper from public.profiles where user_id = (select auth.uid());
  return (
    with tasks as (
      select e.day, t.at, b.position, r.position as row_position, jsonb_build_object(
        'service_id', b.id, 'service', b.name, 'time', to_char(t.at, 'HH24:MI'), 'section', r.section, 'name', r.name, 'note', r.note) as task
      from public.roster_entries e
      join public.roster_rows r on r.id = e.row_id
      join public.roster_blocks b on b.id = r.block_id
      cross join lateral (select private.block_time(b, e.day) as at) t
      where e.helper_id = v_helper and e.day >= private.today() and private.is_published(e.day) and t.at is not null
    )
    select jsonb_build_object(
      'linked', v_helper is not null,
      'days', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'day', d.day, 'title', i.title, 'dress_code', i.dress_code,
          'leave', exists (select 1 from public.helper_leaves l where l.helper_id = v_helper and l.day = d.day and l.block_id is null),
          'leave_services', (select coalesce(jsonb_agg(b.name order by private.block_time(b, d.day), b.position), '[]'::jsonb)
            from public.helper_leaves l join public.roster_blocks b on b.id = l.block_id
            where l.helper_id = v_helper and l.day = d.day
              and not exists (select 1 from public.helper_leaves f where f.helper_id = v_helper and f.day = d.day and f.block_id is null)),
          'tasks', (select coalesce(jsonb_agg(task order by at, position, row_position), '[]'::jsonb) from tasks where day = d.day)
        ) order by d.day), '[]'::jsonb)
        from (
          select day from tasks
          union select day from public.helper_leaves where helper_id = v_helper and day >= private.today()
        ) d left join public.roster_days i on i.day = d.day
      )
    )
  );
end $$;

-- NT-4: pembina yang izin di ibadah itu (atau sehari penuh) tidak diingatkan untuk ibadah itu.
create or replace function private.queue_reminders() returns void
language sql security definer set search_path = ''
as $$
  with moment as (
    select private.clock() as at, private.today() as day
  ), services as (
    select p.user_id, e.day, b.id, t.at as start_time, (e.day + t.at) at time zone 'Asia/Jakarta' - interval '30 minutes' as prayer_at,
      jsonb_build_object('name', b.name, 'time', to_char(t.at, 'HH24:MI'), 'prayer', to_char(t.at - interval '30 minutes', 'HH24:MI'),
        'tasks', jsonb_agg(jsonb_build_object('name', r.name, 'note', r.note) order by r.position)) as service
    from moment
    join public.roster_entries e on e.day between moment.day and moment.day + 1
    join public.roster_rows r on r.id = e.row_id
    join public.roster_blocks b on b.id = r.block_id
    join public.profiles p on p.helper_id = e.helper_id and p.status = 'aktif'
    cross join lateral (select private.block_time(b, e.day) as at) t
    where private.is_published(e.day) and t.at is not null
      and not private.is_on_leave(e.helper_id, e.day, b.id)
    group by p.user_id, e.day, b.id, t.at
  )
  insert into public.notices (user_id, kind, key, data, created_at, expires_at)
  select user_id, 'doa', concat(s.day, ' ', id), jsonb_build_object('day', s.day, 'service', service), at, prayer_at + interval '5 minutes'
  from services s join moment on at >= prayer_at - interval '5 minutes' and at < prayer_at
  where private.wants(user_id, 'doa')
  union all
  select user_id, 'besok', s.day::text, jsonb_build_object('day', s.day, 'services', jsonb_agg(service order by start_time),
      'dress_code', (select dress_code from public.roster_days i where i.day = s.day)),
    at, s.day::timestamp at time zone 'Asia/Jakarta'
  from services s join moment on s.day = moment.day + 1 and (at at time zone 'Asia/Jakarta')::time >= '18:00'
  where private.wants(user_id, 'besok')
  group by user_id, s.day, at
  on conflict do nothing
$$;
