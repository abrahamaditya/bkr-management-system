-- AN-9: anak yang dihapus tetap terhitung di ibadah yang pernah ia ikuti, dan namanya tetap ada di daftar hadirnya.
-- Yang disimpan hanya nama dan tanggal lahirnya, supaya jumlah hadir dan umur di Rekap tidak berubah.
create table public.former_kids (
  id text primary key,
  name text not null,
  birth_date date,
  deleted_at timestamptz not null default now()
);
alter table public.former_kids enable row level security;
revoke all on table public.former_kids from anon, authenticated;
grant select on public.former_kids to authenticated;
create policy former_kids_read on public.former_kids for select to authenticated using ((select private.is_staff()));

-- Absennya tidak lagi ikut terhapus bersama anaknya. Foreign key-nya diganti pemeriksaan saat absennya ditulis.
alter table public.attendance drop constraint attendance_kid_id_fkey;
create function private.attendance_needs_kid() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.kids where id = new.kid_id for key share;
  if not found then
    raise exception 'anak_tidak_ditemukan' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger attendance_needs_kid after insert or update of kid_id on public.attendance
for each row execute function private.attendance_needs_kid();

create or replace function private.kids_after_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_columns jsonb;
begin
  if tg_op = 'DELETE' then
    perform private.log('anak_dihapus', old.id, jsonb_build_object('nama', old.name));
    insert into public.former_kids (id, name, birth_date)
    select old.id, old.name, old.birth_date where exists (select 1 from public.attendance where kid_id = old.id);
    return null;
  end if;
  -- Hanya nama kolomnya yang dicatat, supaya data pribadi anak tidak tersalin ke catatan.
  select jsonb_agg(n.key order by n.key) into v_columns
  from jsonb_each(to_jsonb(new)) n
  where n.value is distinct from to_jsonb(old) -> n.key and n.key not in ('updated_at', 'parent_name');
  if v_columns is not null then
    perform private.log('anak_diubah', new.id, jsonb_build_object('kolom', v_columns));
  end if;
  return null;
end $$;

-- Kalau semua kegiatan yang ia ikuti sudah dihapus, namanya tidak perlu disimpan lagi.
create function private.forget_former_kids() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.former_kids f using (select distinct kid_id from gone) g
  where f.id = g.kid_id and not exists (select 1 from public.attendance a where a.kid_id = f.id);
  return null;
end $$;
create trigger attendance_forget_former after delete on public.attendance
referencing old table as gone for each statement execute function private.forget_former_kids();

-- Poin hanya untuk anak yang datanya masih ada, misalnya saat kegiatannya dihapus atau berganti nama.
create or replace function private.add_points(
  p_kid_ids text[], p_period text, p_category text, p_delta integer, p_reason text default null, p_service text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_period is null then
    return;
  end if;
  select array_agg(k.id) into p_kid_ids from (select id from public.kids where id = any (p_kid_ids) order by id for key share) k;
  if p_kid_ids is null then
    return;
  end if;
  insert into public.kid_points (kid_id, period)
  select kid_id, p_period from unnest(p_kid_ids) as kid_id order by kid_id
  on conflict do nothing;
  perform 1 from public.kid_points
  where period = p_period and kid_id = any (p_kid_ids)
  order by kid_id for update;
  with changed as (
    update public.kid_points p set
      kehadiran = case when p_category = 'kehadiran' then greatest(0, p.kehadiran + p_delta) else p.kehadiran end,
      menara_doa = case when p_category = 'menara_doa' then greatest(0, p.menara_doa + p_delta) else p.menara_doa end,
      hafalan = case when p_category = 'hafalan' then greatest(0, p.hafalan + p_delta) else p.hafalan end,
      jiwa_baru = case when p_category = 'jiwa_baru' then greatest(0, p.jiwa_baru + p_delta) else p.jiwa_baru end,
      aktivitas = case when p_category = 'aktivitas' then greatest(0, p.aktivitas + p_delta) else p.aktivitas end
    from public.kid_points old
    where p.period = p_period and p.kid_id = any (p_kid_ids) and old.kid_id = p.kid_id and old.period = p.period
    returning p.kid_id, (to_jsonb(old) ->> p_category)::int as before, (to_jsonb(p) ->> p_category)::int as after
  )
  select count(private.log('poin_diubah', kid_id, jsonb_build_object(
    'periode', p_period, 'kategori', p_category, 'perubahan', after - before, 'menjadi', after,
    'sebab', p_reason, 'kegiatan', p_service))) into p_delta
  from changed where p_reason is not null and after <> before;
end $$;

-- Absen anak yang sudah dihapus tidak bisa dibatalkan.
create or replace function public.cancel_attendance(p_service_id uuid, p_kid_id text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
begin
  perform private.require_staff();
  select * into v_service from public.services where id = p_service_id for share;
  if not found then
    return false;
  end if;
  perform 1 from public.periods where name = v_service.period for share;
  if private.is_locked(v_service.period) then
    raise exception 'periode_terkunci';
  end if;
  if not exists (select 1 from public.kids where id = p_kid_id)
    and exists (select 1 from public.attendance where service_id = p_service_id and kid_id = p_kid_id) then
    raise exception 'anak_tidak_ditemukan' using errcode = '22023';
  end if;
  delete from public.attendance where service_id = p_service_id and kid_id = p_kid_id;
  if not found then
    return false;
  end if;
  perform private.add_points(array[p_kid_id], v_service.period, private.attendance_category(v_service.name), -10, 'batal_absen', v_service.name);
  perform private.log('absen_dibatalkan', p_kid_id, jsonb_build_object('kegiatan', v_service.id, 'nama_kegiatan', v_service.name));
  return true;
end $$;

create or replace function public.merge_kids(p_keep text, p_remove text, p_moved integer, p_duplicate integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan jsonb;
  v_remove public.kids;
  v_helper uuid;
begin
  perform 1 from public.kids where id in (p_keep, p_remove) order by id for update;
  v_plan := private.merge_plan(p_keep, p_remove);
  if (v_plan ->> 'has_points')::boolean then
    raise exception 'gabung_punya_poin';
  end if;
  if (v_plan ->> 'moved')::int is distinct from p_moved or (v_plan ->> 'duplicate')::int is distinct from p_duplicate then
    raise exception 'data_berubah';
  end if;
  select * into v_remove from public.kids where id = p_remove;
  update public.attendance a set kid_id = p_keep
  where a.kid_id = p_remove
    and not exists (select 1 from public.attendance k where k.kid_id = p_keep and k.service_id = a.service_id);
  -- Sisanya di kegiatan yang juga dihadiri p_keep, jadi sudah terhitung.
  delete from public.attendance where kid_id = p_remove;
  update public.kids set
    birth_date = coalesce(birth_date, v_remove.birth_date),
    father_name = case when v_plan -> 'filled' ? 'father_name' then v_remove.father_name else father_name end,
    mother_name = case when v_plan -> 'filled' ? 'mother_name' then v_remove.mother_name else mother_name end,
    guardian_name = case when v_plan -> 'filled' ? 'guardian_name' then v_remove.guardian_name else guardian_name end,
    mobile = coalesce(mobile, v_remove.mobile),
    school = coalesce(school, v_remove.school),
    address = coalesce(address, v_remove.address),
    group_name = coalesce(group_name, v_remove.group_name)
  where id = p_keep;
  -- GB-7: gembala anak yang dipertahankan tidak berubah. Kalau belum punya, ikut gembala data yang dihapus.
  delete from public.shepherds where kid_id = p_remove returning helper_id into v_helper;
  if found then
    perform private.log_shepherd(p_remove, v_remove.name, v_helper, null, 'digabung');
    insert into public.shepherds (kid_id, helper_id) values (p_keep, v_helper) on conflict (kid_id) do nothing;
    if found then
      perform private.log_shepherd(p_keep, (select name from public.kids where id = p_keep), null, v_helper, 'digabung');
    end if;
  end if;
  -- KR-9: riwayat dan pembayaran kartu lamanya tetap tersimpan.
  update public.card_events set kid_id = p_keep, old_kid_id = coalesce(old_kid_id, p_remove) where kid_id = p_remove;
  update public.card_payments set kid_id = p_keep where kid_id = p_remove;
  perform private.log('anak_digabung', p_keep, v_plan || jsonb_build_object('dihapus', p_remove, 'nama_dihapus', v_remove.name));
  delete from public.kids where id = p_remove;
end $$;

-- former: data anaknya sudah dihapus.
create or replace function public.service_attendance(p_service_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'service', private.service_json(s),
    'present', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kid_id', a.kid_id, 'name', coalesce(k.name, f.name), 'birth_date', coalesce(k.birth_date, f.birth_date), 'group_name', k.group_name,
        'former', k.id is null, 'attended_at', a.attended_at, 'method', a.method
      ) order by a.attended_at desc, coalesce(k.name, f.name)), '[]'::jsonb)
      from public.attendance a left join public.kids k on k.id = a.kid_id left join public.former_kids f on f.id = a.kid_id
      where a.service_id = s.id
    )
  )
  from public.services s where s.id = p_service_id
$$;

-- Ditambah former: nama di balik ID di times yang data anaknya sudah dihapus.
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
    'former', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'birth_date', birth_date) order by lower(name), id), '[]'::jsonb)
      from public.former_kids where id in (select kid_id from present)),
    -- Hanya untuk satu ibadah atau ibadah khusus.
    'helpers', case when p_names is null then '[]'::jsonb else private.served_helpers(p_scope, p_from, p_to, p_names) end
  )
$$;
