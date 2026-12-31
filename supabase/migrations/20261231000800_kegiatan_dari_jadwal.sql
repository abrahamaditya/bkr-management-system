-- JD-12 sampai JD-14: kegiatan ibadah MDL dibuat dari jadwal pelayanan.

-- JD-11: bulan yang jadwalnya sudah dibuat Super Admin. Kegiatan hanya dibuat untuk bulan yang ada di sini.
create table public.roster_months (
  month date primary key check (extract(day from month) = 1),
  made_at timestamptz not null
);
insert into public.roster_months (month, made_at)
select date_trunc('month', day::timestamp)::date, now() from (
  select day from public.roster_entries
  union select special_date from public.roster_blocks where special_date is not null
  union select month from public.roster_publications
) d group by 1;

-- JD-13: jam ibadah yang berbeda di satu tanggal. start_time kosong berarti ibadahnya ditiadakan.
create table public.roster_times (
  block_id uuid not null references public.roster_blocks (id) on delete cascade,
  day date not null,
  start_time time(0),
  primary key (block_id, day)
);

-- Ibadah di jadwal yang membuat kegiatan ini. Kosong untuk kegiatan yang ditambah sendiri.
alter table public.services add column roster_block uuid references public.roster_blocks (id) on delete set null;
create unique index services_one_per_block on public.services (roster_block, service_date) where roster_block is not null;

alter table public.roster_months enable row level security;
alter table public.roster_times enable row level security;
grant select on public.roster_months, public.roster_times to authenticated;
create policy roster_months_read on public.roster_months for select to authenticated using ((select private.is_staff()));
create policy roster_times_read on public.roster_times for select to authenticated using ((select private.is_staff()));

-- Jam satu ibadah di satu tanggal. null berarti tidak ada ibadahnya.
create function private.block_time(b public.roster_blocks, p_day date) returns time
language sql stable set search_path = ''
as $$
  select case when t.block_id is null then b.start_time else t.start_time end
  from (values (1)) one left join public.roster_times t on t.block_id = b.id and t.day = p_day
$$;

-- Kegiatan yang seharusnya ada mulai hari ini, menurut jadwal bulan-bulan yang sudah dibuat.
create function private.planned_services() returns table (block_id uuid, day date, name text, start_time time)
language sql stable set search_path = ''
as $$
  select b.id, d.day, b.name, private.block_time(b, d.day)
  from public.roster_months m
  cross join lateral (
    select g::date as day from generate_series(m.month::timestamp, m.month + interval '1 month - 1 day', interval '1 day') g
  ) d
  join public.roster_blocks b on not b.removed
    and (b.special_date = d.day or (b.special_date is null and private.is_regular_day(d.day)))
  where d.day >= private.today() and private.block_time(b, d.day) is not null
$$;

-- Yang absennya sudah bisa diisi, atau sudah ada laporannya, tidak diubah lagi oleh jadwal.
create function private.follows_roster(s public.services) returns boolean
language sql stable set search_path = ''
as $$
  select s.service_date >= private.today() and private.can_move(s) and not exists (select 1 from public.service_reports where service_id = s.id)
$$;

-- JD-12: menyamakan kegiatan dengan jadwal. Hasilnya jumlah kegiatan yang baru dibuat.
create function private.sync_services() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_added integer;
begin
  if private.branch() <> 'mdl' then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('kegiatan_dari_jadwal'));
  perform set_config('bkr.dari_jadwal', '1', true);
  delete from public.services s
  where s.roster_block is not null and private.follows_roster(s)
    and not exists (select 1 from private.planned_services() p where p.block_id = s.roster_block and p.day = s.service_date);
  update public.services s set start_time = p.start_time
  from private.planned_services() p
  where s.roster_block = p.block_id and s.service_date = p.day and s.start_time <> p.start_time and private.follows_roster(s)
    and not exists (select 1 from public.services o
      where lower(btrim(o.name)) = lower(btrim(s.name)) and o.service_date = s.service_date and o.start_time = p.start_time);
  -- Kegiatan bernama sama yang sudah ada di tanggal itu tidak dibuat dua kali, walaupun jamnya berbeda.
  insert into public.services (name, service_date, start_time, roster_block)
  select p.name, p.day, p.start_time, p.block_id from private.planned_services() p
  where (p.day + p.start_time) at time zone 'Asia/Jakarta' > private.clock()
    and not exists (select 1 from public.services s
      where s.service_date = p.day and (s.roster_block = p.block_id or lower(btrim(s.name)) = lower(btrim(p.name))))
  order by p.day, p.start_time
  on conflict do nothing;
  get diagnostics v_added = row_count;
  perform set_config('bkr.dari_jadwal', '', true);
  return v_added;
end $$;

-- JD-14: jam yang diubah di Kegiatan ikut berubah di jadwal tanggal itu. Yang dihapus atau dipindah harinya hilang dari jadwal tanggal itu.
create function private.services_tell_roster() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_gone boolean := tg_op = 'DELETE' or new.service_date <> old.service_date;
begin
  if coalesce(current_setting('bkr.dari_jadwal', true), '') = '1' or old.service_date < private.today() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if v_gone or new.start_time <> old.start_time then
    insert into public.roster_times (block_id, day, start_time)
    values (old.roster_block, old.service_date, case when not v_gone then new.start_time end)
    on conflict (block_id, day) do update set start_time = excluded.start_time;
    -- Kembali ke jam biasanya, jadi mengikuti format lagi.
    delete from public.roster_times t using public.roster_blocks b
    where b.id = t.block_id and t.block_id = old.roster_block and t.day = old.service_date and t.start_time = b.start_time;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if v_gone then
    new.roster_block := null;
  end if;
  return new;
end $$;
create trigger services_tell_roster before update or delete on public.services
  for each row when (old.roster_block is not null) execute function private.services_tell_roster();

create or replace function private.service_json(s public.services, p_locked boolean, p_present bigint) returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'), 'scope', s.scope,
    'locked', p_locked, 'present', p_present, 'incomplete', s.attendance_incomplete,
    'scheduled', s.roster_block is not null and s.service_date >= private.today()
  )
$$;

-- ---------- Menyusun jadwal ----------

-- JD-11 dan JD-12. Hasilnya jumlah kegiatan yang dibuat.
create function public.make_roster(p_month text) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  insert into public.roster_months (month, made_at) values (private.month_start(p_month), private.clock()) on conflict do nothing;
  if found then
    perform private.log('jadwal_dibuat', p_month);
  end if;
  return private.sync_services();
end $$;

-- JD-13. p_times: ID ibadah ke jam mulainya di tanggal itu, atau null kalau ibadahnya ditiadakan.
create function public.save_roster_times(p_day date, p_times jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_item record;
begin
  perform private.require_roster_editor();
  if p_day < private.today() then
    raise exception 'tanggal_jadwal_tidak_cocok' using errcode = '22023';
  end if;
  for v_item in
    select b.id, b.special_date, b.start_time as usual, private.block_time(b, p_day) as now, t.value::time as wanted
    from jsonb_each_text(p_times) t join public.roster_blocks b on b.id = t.key::uuid
    where not b.removed and (b.special_date = p_day or (b.special_date is null and private.is_regular_day(p_day)))
  loop
    if v_item.wanted is distinct from v_item.now and exists (select 1 from public.services s
      where s.roster_block = v_item.id and s.service_date = p_day and not private.follows_roster(s)) then
      raise exception 'ibadah_sudah_berjalan';
    end if;
    -- Jam hari khusus memang hanya untuk tanggal itu, jadi langsung diubah di ibadahnya.
    if v_item.special_date is not null and v_item.wanted is not null then
      update public.roster_blocks set start_time = v_item.wanted where id = v_item.id;
    end if;
    if v_item.wanted is null or (v_item.special_date is null and v_item.wanted <> v_item.usual) then
      insert into public.roster_times (block_id, day, start_time) values (v_item.id, p_day, v_item.wanted)
      on conflict (block_id, day) do update set start_time = excluded.start_time;
    else
      delete from public.roster_times where block_id = v_item.id and day = p_day;
    end if;
  end loop;
  perform private.sync_services();
end $$;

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
      and not exists (select 1 from public.helper_leaves l where l.helper_id = e.helper_id and l.day = p_to)
      and not exists (select 1 from public.roster_entries t where t.row_id = e.row_id and t.day = p_to)
    order by e.id
    returning row_id
  )
  select count(distinct row_id) into v_filled from copied;
  return v_filled;
end $$;

-- JD-6: jam yang sudah diubah untuk tanggal itu, dan kegiatannya, ikut pindah ke hari khusus.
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

create or replace function public.remove_special_day(p_day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  if not private.is_special_day(p_day) then
    raise exception 'sudah_tidak_ada';
  end if;
  perform private.log('hari_khusus_dihapus', p_day::text, jsonb_build_object('nama', (select title from public.roster_days where day = p_day)));
  -- Kegiatannya dihapus dulu, selagi masih terhubung ke hari khusus ini. Setelah itu kegiatan hari Minggu biasa dibuat lagi.
  update public.roster_blocks set removed = true where special_date = p_day;
  perform private.sync_services();
  delete from public.roster_blocks where special_date = p_day;
  update public.roster_days set title = null where day = p_day;
  perform private.sync_services();
end $$;

create or replace function public.save_roster_block(
  p_id uuid, p_name text, p_time time, p_team text, p_special_date date default null, p_copy_from uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_before public.roster_blocks;
begin
  perform private.require_roster_editor();
  if p_id is not null then
    select * into v_before from public.roster_blocks where id = p_id for update;
    if not found then
      raise exception 'sudah_tidak_ada';
    end if;
    update public.roster_blocks set name = btrim(p_name), start_time = p_time, team = nullif(btrim(p_team), '') where id = p_id;
    -- Hari khusus hanya punya satu tanggal, jadi jam di formatnya yang berlaku.
    delete from public.roster_times where block_id = p_id and day = v_before.special_date and start_time is not null;
    if v_before.name <> btrim(p_name) then
      update public.services s set name = btrim(p_name)
      where s.roster_block = p_id and s.name = v_before.name and private.follows_roster(s)
        and not exists (select 1 from public.services o
          where lower(btrim(o.name)) = lower(btrim(p_name)) and o.service_date = s.service_date and o.start_time = s.start_time and o.id <> s.id);
    end if;
    perform private.sync_services();
    return p_id;
  end if;
  insert into public.roster_blocks (name, start_time, team, special_date, position)
  values (btrim(p_name), p_time, nullif(btrim(p_team), ''), p_special_date, (select coalesce(max(position), 0) + 1 from public.roster_blocks))
  returning id into v_id;
  insert into public.roster_rows (block_id, section, name, note, duty, position)
  select v_id, section, name, note, duty, position from public.roster_rows where block_id = p_copy_from and not removed;
  perform private.sync_services();
  return v_id;
end $$;

create or replace function public.remove_roster_block(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
begin
  perform private.require_roster_editor();
  select name into v_name from public.roster_blocks where id = p_id;
  if not found then
    raise exception 'sudah_tidak_ada';
  end if;
  perform private.log('ibadah_jadwal_dihapus', p_id::text, jsonb_build_object('nama', v_name));
  delete from public.roster_entries e using public.roster_rows r
  where r.id = e.row_id and r.block_id = p_id and e.day >= private.today();
  update public.roster_blocks set removed = true where id = p_id;
  perform private.sync_services();
  delete from public.roster_blocks b where id = p_id
    and not exists (select 1 from public.roster_entries e join public.roster_rows r on r.id = e.row_id where r.block_id = b.id);
end $$;

-- ---------- Membaca jadwal, dengan jam di tanggalnya ----------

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
        'leaves', (select coalesce(jsonb_agg(l.helper_id), '[]'::jsonb) from public.helper_leaves l where l.day = d.day)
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
      'id', id, 'name', name, 'active', active, 'duties', to_jsonb(duties), 'teams', to_jsonb(teams)) order by lower(name)), '[]'::jsonb)
      from public.helpers)
  )
$$;

create or replace function public.helper_detail(p_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'helper', jsonb_build_object('id', h.id, 'name', h.name, 'mobile', h.mobile, 'birth_date', h.birth_date,
      'duties', to_jsonb(h.duties), 'teams', to_jsonb(h.teams), 'active', h.active),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', e.day, 'service', b.name, 'time', to_char(t.at, 'HH24:MI'), 'task', r.name, 'note', r.note) order by e.day, t.at, r.position), '[]'::jsonb)
      from public.roster_entries e
      join public.roster_rows r on r.id = e.row_id
      join public.roster_blocks b on b.id = r.block_id
      cross join lateral (select private.block_time(b, e.day) as at) t
      where e.helper_id = h.id and e.day >= private.today() and t.at is not null),
    'leaves', (select coalesce(jsonb_agg(l.day order by l.day), '[]'::jsonb)
      from public.helper_leaves l where l.helper_id = h.id and l.day >= private.today())
  )
  from public.helpers h where h.id = p_id
$$;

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
          'leave', exists (select 1 from public.helper_leaves l where l.helper_id = v_helper and l.day = d.day),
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

-- NT-1: jam yang berubah ikut dihitung sebagai perubahan tugas.
create or replace function private.roster_prints(p_month date) returns table (helper_id uuid, print text, days jsonb)
language sql stable set search_path = ''
as $$
  select e.helper_id,
    md5(string_agg(concat_ws('|', e.day, t.at, b.name, r.name), E'\n' order by e.day, t.at, b.name, r.position, r.name)),
    jsonb_agg(distinct e.day)
  from public.roster_entries e
  join public.roster_rows r on r.id = e.row_id
  join public.roster_blocks b on b.id = r.block_id
  cross join lateral (select private.block_time(b, e.day) as at) t
  where e.helper_id is not null and e.day >= p_month and e.day < p_month + interval '1 month' and t.at is not null
  group by e.helper_id
$$;

-- NT-2 dan NT-3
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
      and not exists (select 1 from public.helper_leaves l where l.helper_id = e.helper_id and l.day = e.day)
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

revoke all on function private.block_time(public.roster_blocks, date), private.planned_services(), private.follows_roster(public.services),
  private.sync_services(), private.services_tell_roster() from public, anon, authenticated;
grant execute on function private.block_time(public.roster_blocks, date) to authenticated;
revoke all on function public.make_roster(text), public.save_roster_times(date, jsonb) from public, anon;
grant execute on function public.make_roster(text), public.save_roster_times(date, jsonb) to authenticated;
