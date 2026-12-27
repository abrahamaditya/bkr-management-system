-- Laporan ibadah digital, pengganti form kertas (LI-1 sampai LI-18). Hanya MDL.
-- Semua tabelnya tertutup. Aplikasi hanya memakai fungsi di bawah.

-- LI-9
create table public.report_posts (
  service_name text not null check (btrim(service_name) <> ''),
  post text not null check (post in ('koordinator', 'wakil', 'penggerak')),
  helper_id uuid not null references public.helpers (id) on delete cascade,
  primary key (service_name, helper_id)
);
create index report_posts_by_helper on public.report_posts (helper_id);
alter table public.report_posts enable row level security;

-- LI-9: koordinator dan wakil koordinator memegang hak superadmin selama jabatannya belum dicabut.
create function private.leads_service(p_helper uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.report_posts where helper_id = p_helper and post in ('koordinator', 'wakil')) $$;

create or replace function private.my_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select case when private.leads_service(helper_id) then 'superadmin' else role end
  from public.profiles where user_id = (select auth.uid()) and status = 'aktif'
$$;

create or replace function public.my_account() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', status, 'role', coalesce(private.my_role(), role), 'full_name', full_name, 'nickname', nickname, 'birth_date', birth_date,
    'address', address, 'welcomed', welcomed_at is not null)
  from public.profiles where user_id = (select auth.uid())
$$;

-- AK-14: jabatan bisa dicabut kapan saja, jadi harus selalu ada superadmin yang tidak bergantung pada jabatannya.
create function private.keep_superadmin() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where role = 'superadmin' and status = 'aktif') then
    raise exception 'superadmin_terakhir' using errcode = '22023';
  end if;
  return null;
end $$;
create trigger profiles_keep_superadmin after update of role, status on public.profiles
  for each row when (old.role = 'superadmin' and old.status = 'aktif' and (new.role <> 'superadmin' or new.status <> 'aktif'))
  execute function private.keep_superadmin();

-- Tanpa baris di sini, laporannya belum pernah diisi.
create table public.service_reports (
  service_id uuid primary key references public.services (id) on delete cascade,
  status text not null check (status in ('draf', 'menunggu', 'penyesuaian', 'ditandatangani')),
  -- LI-7: naik setiap kali isinya berubah, supaya dua HP tidak saling menimpa.
  version integer not null,
  content jsonb not null,
  offering bigint check (offering between 0 and 100000000000),
  -- LI-8: yang masih perlu disesuaikan.
  note text,
  updated_at timestamptz not null,
  updated_by uuid references auth.users (id) on delete set null,
  submitted_at timestamptz,
  submitted_by uuid references auth.users (id) on delete set null,
  signed_at timestamptz,
  -- Nama, jabatan, dan coretan tanda tangan waktu menandatangani, jadi tidak ikut berubah.
  signer jsonb,
  check ((status = 'ditandatangani') = (signer is not null and signed_at is not null))
);
alter table public.service_reports enable row level security;

-- LI-11: isi laporan setiap kali dikirim, ditandatangani, atau dibuka lagi.
create table public.service_report_events (
  id bigint generated always as identity primary key,
  service_id uuid not null references public.services (id) on delete cascade,
  at timestamptz not null,
  actor uuid references auth.users (id) on delete set null,
  action text not null check (action in ('dikirim', 'ditandatangani', 'penyesuaian')),
  note text,
  content jsonb not null,
  offering bigint
);
create index service_report_events_by_service on public.service_report_events (service_id, id);
alter table public.service_report_events enable row level security;

-- LI-10: garis tanda tangan di bidang 1000 x 400, dalam bentuk path SVG.
create table private.signatures (
  user_id uuid primary key references auth.users (id) on delete cascade,
  strokes text not null check (length(strokes) between 20 and 20000 and strokes ~ '^(M[0-9]+ [0-9]+(L[0-9]+ [0-9]+)+)+$')
);

-- LI-14: kegiatan sebelum aplikasi dipakai sudah punya laporan kertas, jadi tidak ditagih.
alter table public.app_settings add column reports_from date not null default private.today();

create function private.require_reports() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  if private.branch() <> 'mdl' then
    raise exception 'laporan_ibadah_tidak_tersedia' using errcode = '22023';
  end if;
end $$;

create function private.only_superadmin() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
end $$;

create function private.report_closes(s public.services) returns timestamptz
language sql stable set search_path = ''
as $$ select (s.service_date + s.start_time) at time zone 'Asia/Jakarta' + interval '105 minutes' $$;

-- LI-1: Menara Doa tidak punya laporan ibadah.
create function private.has_report(s public.services) returns boolean
language sql immutable set search_path = ''
as $$ select s.name !~* 'menara doa' $$;

create function private.report_due(s public.services) returns boolean
language sql stable set search_path = ''
as $$ select private.has_report(s) and s.service_date >= (select reports_from from public.app_settings) $$;

-- Ibadah di jadwal yang dilaporkan kegiatan ini, dicocokkan dari namanya (JD-1).
create function private.report_block(s public.services) returns uuid
language sql stable set search_path = ''
as $$
  select b.id from public.roster_blocks b
  where lower(btrim(b.name)) = lower(s.name)
    and (b.special_date = s.service_date or (b.special_date is null and private.is_regular_day(s.service_date)))
  order by b.removed, b.position limit 1
$$;

-- LI-7 dan LI-9: siapa mengurus laporan ini, selain superadmin. user_id kosong berarti belum punya akun aktif.
create function private.report_team(s public.services) returns table (user_id uuid, name text, post text)
language sql stable set search_path = ''
as $$
  select p.user_id, h.name, t.post
  from (
    select helper_id, post from public.report_posts where lower(btrim(service_name)) = lower(s.name)
    union all
    select e.helper_id, 'pencatat' from public.roster_entries e join public.roster_rows r on r.id = e.row_id
    where r.block_id = private.report_block(s) and e.day = s.service_date and r.name ilike 'Pencatat Laporan%' and private.is_published(e.day)
  ) t
  join public.helpers h on h.id = t.helper_id
  left join public.profiles p on p.helper_id = h.id and p.status = 'aktif'
$$;

-- Jabatan akun yang sedang masuk di laporan ini. null berarti bukan bagiannya.
create function private.report_role(s public.services) returns text
language sql stable set search_path = ''
as $$
  select post from (
    select post from private.report_team(s) where user_id = (select auth.uid())
    union all select 'superadmin' where private.is_superadmin()
  ) r order by array_position(array['koordinator', 'wakil', 'penggerak', 'superadmin', 'pencatat'], post) limit 1
$$;

-- Isian awal: kelas dan nama yang melayani, dari jadwal (LI-2 dan LI-3). Nama di jadwal yang belum terbit tidak ikut (JD-11).
create function private.report_draft(s public.services) returns jsonb
language sql stable set search_path = ''
as $$
  with rows as (
    select r.position, r.section, r.name, r.note, r.duty, r.removed,
      (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', coalesce(h.name, e.other_name)) order by e.id), '[]'::jsonb)
        from public.roster_entries e left join public.helpers h on h.id = e.helper_id
        where e.row_id = r.id and e.day = s.service_date and private.is_published(e.day)) as people
    from public.roster_rows r where r.block_id = private.report_block(s)
  ), tasks as (
    select position, section, name, note, duty, people from rows where people <> '[]'::jsonb or not removed
    -- LI-6: penghitung persembahan selalu ditanyakan.
    union all select 1000, 'Laporan', 'Hitung Persembahan', null, null, '[]'::jsonb
    where not exists (select 1 from rows where name ilike 'Hitung Persembahan%')
  )
  select jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', case when name = 'Firman' then 'Semua Kelas' else name end, 'kids', null, 'lesson', '', 'activity', '') order by position), '[]'::jsonb)
      from tasks where duty = 'Firman'),
    'tasks', (select jsonb_agg(jsonb_build_object(
        'section', section, 'name', name, 'note', note, 'planned', people, 'served', people) order by position) from tasks),
    'hall', null, 'companions', null, 'receiver', '', 'remarks', '')
$$;

create function private.clean_people(p_people jsonb) returns jsonb
language sql stable set search_path = ''
as $$
  -- Nama pembina selalu diambil dari datanya. Yang sudah dihapus tetap memakai nama terakhirnya.
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', left(coalesce(h.name, btrim(p ->> 'name')), 80)) order by n), '[]'::jsonb)
  from jsonb_array_elements(p_people) with ordinality u(p, n) left join public.helpers h on h.id = (p ->> 'id')::uuid
  where coalesce(h.name, btrim(p ->> 'name'), '') <> ''
$$;

-- Isian dari aplikasi disusun ulang, jadi yang tersimpan hanya kolom yang dikenal.
create function private.clean_report(p_content jsonb) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_content is null or octet_length(p_content::text) > 100000 then
    raise exception 'isian_laporan_tidak_valid' using errcode = '22023';
  end if;
  select jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('name', btrim(c ->> 'name'), 'kids', (c ->> 'kids')::integer,
        'lesson', btrim(coalesce(c ->> 'lesson', '')), 'activity', btrim(coalesce(c ->> 'activity', ''))) order by n), '[]'::jsonb)
      from jsonb_array_elements(p_content -> 'classes') with ordinality u(c, n) where btrim(coalesce(c ->> 'name', '')) <> ''),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('section', btrim(coalesce(t ->> 'section', '')), 'name', btrim(t ->> 'name'),
        'note', nullif(btrim(coalesce(t ->> 'note', '')), ''), 'planned', private.clean_people(t -> 'planned'), 'served', private.clean_people(t -> 'served')) order by n), '[]'::jsonb)
      from jsonb_array_elements(p_content -> 'tasks') with ordinality u(t, n) where btrim(coalesce(t ->> 'name', '')) <> ''),
    'hall', (p_content ->> 'hall')::integer, 'companions', (p_content ->> 'companions')::integer,
    'receiver', btrim(coalesce(p_content ->> 'receiver', '')), 'remarks', btrim(coalesce(p_content ->> 'remarks', ''))
  ) into v;
  if exists (
    select 1 from (
      select (c ->> 'kids')::integer as n from jsonb_array_elements(v -> 'classes') c
      union all select (v ->> 'hall')::integer union all select (v ->> 'companions')::integer
    ) numbers where n not between 0 and 9999
  ) then
    raise exception 'isian_laporan_tidak_valid' using errcode = '22023';
  end if;
  return v;
end $$;

-- LI-6: yang wajib terisi sebelum dikirim.
create function private.report_complete(r public.service_reports) returns boolean
language sql immutable set search_path = ''
as $$
  select r.offering is not null and r.content ->> 'companions' is not null
    and jsonb_array_length(r.content -> 'classes') > 0
    and not exists (select 1 from jsonb_array_elements(r.content -> 'classes') c where c ->> 'kids' is null)
    and exists (select 1 from jsonb_array_elements(r.content -> 'tasks') t where t ->> 'name' ilike 'Hitung Persembahan%' and t -> 'served' <> '[]'::jsonb)
$$;

-- p_role kosong: bukan pengurus laporan ini, jadi isinya baru terlihat setelah ditandatangani (LI-12).
create function private.report_json(s public.services, p_role text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'service', private.service_json(s), 'role', p_role,
    'status', coalesce(r.status, 'belum'), 'version', coalesce(r.version, 0),
    'content', case when p_role is not null or r.status = 'ditandatangani' then coalesce(r.content, private.report_draft(s)) end,
    'offering', case when private.is_superadmin() then r.offering end, 'offering_filled', r.offering is not null,
    'note', case when p_role is not null then r.note end,
    'updated_at', r.updated_at, 'updated_by', private.staff_name(r.updated_by),
    'submitted_at', r.submitted_at, 'submitted_by', private.staff_name(r.submitted_by), 'mine', coalesce(r.submitted_by = (select auth.uid()), false),
    'signed_at', r.signed_at, 'signer', case when p_role is null then r.signer - 'strokes' else r.signer end)
  from (select 1) o left join public.service_reports r on r.service_id = s.id
$$;

create function public.service_report(p_service_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.services;
  v_role text;
begin
  perform private.require_reports();
  select * into s from public.services where id = p_service_id;
  if not found or not private.has_report(s) then
    return null;
  end if;
  v_role := private.report_role(s);
  return private.report_json(s, v_role) || jsonb_build_object(
    'team', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'post', post, 'reached', user_id is not null)
        order by array_position(array['koordinator', 'wakil', 'penggerak', 'pencatat'], post), lower(name)), '[]'::jsonb) from private.report_team(s)),
    'events', case when v_role is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'by', private.staff_name(actor), 'action', action, 'note', note) order by id desc), '[]'::jsonb)
      from public.service_report_events where service_id = s.id) end,
    'people', case when v_role is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'duties', to_jsonb(duties)) order by lower(name)), '[]'::jsonb) from public.helpers where active) end,
    'signature', (select strokes from private.signatures where user_id = (select auth.uid()))
  );
end $$;

-- LI-13: semua ibadah di satu tanggal, untuk lembar Persembahan Kasih. Isinya jumlah persembahan, jadi hanya untuk superadmin (LI-12).
create function public.day_service_reports(p_day date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_reports();
  perform private.only_superadmin();
  return (
    select coalesce(jsonb_agg(private.report_json(s, private.report_role(s)) order by s.start_time, s.name), '[]'::jsonb)
    from public.services s where s.service_date = p_day and private.has_report(s)
  );
end $$;

-- LI-18: satu baris per kegiatan yang sudah mulai. Angkanya baru terisi setelah ditandatangani, dan rupiahnya hanya untuk superadmin.
create function public.service_report_rows(p_scope text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_superadmin boolean := private.is_superadmin();
begin
  perform private.require_reports();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'service_id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'),
      'status', coalesce(r.status, 'belum'), 'late', r.status is distinct from 'ditandatangani' and private.clock() >= private.report_closes(s),
      'present', (select count(*) from public.attendance a where a.service_id = s.id),
      'numbers', case when r.status = 'ditandatangani' then jsonb_build_object(
        'kids', (select coalesce(sum((c ->> 'kids')::integer), 0) from jsonb_array_elements(r.content -> 'classes') c),
        'hall', (r.content ->> 'hall')::integer, 'companions', (r.content ->> 'companions')::integer,
        'helpers', (select count(distinct coalesce(p ->> 'id', lower(p ->> 'name')))
          from jsonb_array_elements(r.content -> 'tasks') t, jsonb_array_elements(t -> 'served') p),
        'offering', case when v_superadmin then r.offering end,
        'signer', r.signer ->> 'name',
        'changes', (select coalesce(jsonb_agg(jsonb_build_object('task', t ->> 'name', 'planned', planned, 'served', served)), '[]'::jsonb)
          from jsonb_array_elements(r.content -> 'tasks') t,
            lateral (select coalesce(jsonb_agg(p ->> 'name' order by p ->> 'name'), '[]'::jsonb) as planned from jsonb_array_elements(t -> 'planned') p) a,
            lateral (select coalesce(jsonb_agg(p ->> 'name' order by p ->> 'name'), '[]'::jsonb) as served from jsonb_array_elements(t -> 'served') p) b
          where planned <> '[]'::jsonb and planned <> served)) end
    ) order by s.service_date desc, s.start_time, s.name), '[]'::jsonb)
    from public.services s left join public.service_reports r on r.service_id = s.id
    where s.scope = p_scope and private.has_report(s)
      and (r.service_id is not null or (private.report_due(s) and private.clock() >= (s.service_date + s.start_time) at time zone 'Asia/Jakarta'))
  );
end $$;

-- LI-14: laporan yang masih menggantung dan menjadi urusan akun ini. Yang paling lama di atas.
-- Koordinator dan wakilnya hanya diingatkan soal ibadahnya sendiri. Superadmin lainnya melihat semuanya.
create function public.report_alerts() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_all boolean := exists (select 1 from public.profiles where user_id = v_user and role = 'superadmin');
begin
  perform private.require_reports();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('service_id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'),
      'status', s.status, 'note', s.note) order by s.service_date, s.start_time, s.name), '[]'::jsonb)
    from (
      select o.*, coalesce(r.status, 'belum') as status, r.note
      from public.services o left join public.service_reports r on r.service_id = o.id
      where private.report_due(o) and r.status is distinct from 'ditandatangani'
        and private.clock() >= private.report_closes(o)
        and (v_all or exists (select 1 from private.report_team(o) where user_id = v_user))
    ) s
  );
end $$;

-- ---------- Mengisi, mengirim, dan menandatangani ----------

-- Kegiatannya dikunci supaya tidak dihapus di tengah jalan. p_signs: hanya untuk yang boleh menandatangani (LI-10).
create function private.report_service(p_service_id uuid, p_signs boolean default false) returns public.services
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services;
  v_role text;
begin
  perform private.require_reports();
  select * into s from public.services where id = p_service_id for share;
  if not found or not private.has_report(s) then
    raise exception 'sudah_tidak_ada' using errcode = '22023';
  end if;
  v_role := private.report_role(s);
  if v_role is null or (p_signs and v_role = 'pencatat') then
    raise exception 'bukan_petugas_laporan' using errcode = '42501';
  end if;
  return s;
end $$;

create function private.lock_report(p_service_id uuid, p_version integer, p_statuses text[]) returns public.service_reports
language plpgsql security definer set search_path = ''
as $$
declare
  r public.service_reports;
begin
  select * into r from public.service_reports where service_id = p_service_id for update;
  -- LI-7: isi yang dilihat harus sama dengan yang tersimpan.
  if not found or r.version <> p_version or r.status <> all (p_statuses) then
    raise exception 'laporan_diubah' using errcode = '22023';
  end if;
  return r;
end $$;

create function private.log_report(r public.service_reports, p_action text, p_note text) returns void
language sql security definer set search_path = ''
as $$
  insert into public.service_report_events (service_id, at, actor, action, note, content, offering)
  values (r.service_id, private.clock(), (select auth.uid()), p_action, p_note, r.content, r.offering)
$$;

-- LI-17. Yang melakukannya sendiri tidak perlu dikabari.
create function private.tell_report(s public.services, p_users uuid[], p_type text, p_key text, p_note text, p_hours integer) returns void
language sql security definer set search_path = ''
as $$
  insert into public.notices (user_id, kind, key, data, created_at, expires_at)
  select distinct u, 'laporan', concat_ws(' ', p_type, s.id, p_key), jsonb_build_object('type', p_type, 'service_id', s.id, 'name', s.name, 'day', s.service_date,
      'by', private.staff_name((select auth.uid())), 'note', p_note),
    private.clock(), private.clock() + make_interval(hours => p_hours)
  from unnest(p_users) u where u is not null and u is distinct from (select auth.uid()) and private.wants(u, 'laporan')
  on conflict do nothing
$$;

-- p_offering null berarti jumlahnya tidak diganti, karena pengisinya tidak bisa melihat jumlah yang sudah tersimpan (LI-12).
create function public.save_service_report(p_service_id uuid, p_version integer, p_content jsonb, p_offering bigint default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services := private.report_service(p_service_id);
  r public.service_reports;
  v_content jsonb := private.clean_report(p_content);
begin
  if p_offering not between 0 and 100000000000 then
    raise exception 'isian_laporan_tidak_valid' using errcode = '22023';
  end if;
  if p_version = 0 then
    insert into public.service_reports (service_id, status, version, content, offering, updated_at, updated_by)
    values (s.id, 'draf', 1, v_content, p_offering, private.clock(), (select auth.uid()))
    on conflict do nothing;
    if not found then
      raise exception 'laporan_diubah' using errcode = '22023';
    end if;
    return 1;
  end if;
  r := private.lock_report(s.id, p_version, '{draf,penyesuaian}');
  update public.service_reports set content = v_content, offering = coalesce(p_offering, offering), version = version + 1,
    updated_at = private.clock(), updated_by = (select auth.uid())
  where service_id = s.id;
  return p_version + 1;
end $$;

create function private.check_report(s public.services, r public.service_reports) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if private.clock() < (s.service_date + s.start_time) at time zone 'Asia/Jakarta' then
    raise exception 'ibadah_belum_mulai' using errcode = '22023';
  end if;
  if not private.report_complete(r) then
    raise exception 'laporan_belum_lengkap' using errcode = '22023';
  end if;
end $$;

create function public.submit_service_report(p_service_id uuid, p_version integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services := private.report_service(p_service_id);
  r public.service_reports := private.lock_report(p_service_id, p_version, '{draf,penyesuaian}');
  v_users uuid[];
begin
  perform private.check_report(s, r);
  update public.service_reports set status = 'menunggu', note = null, submitted_at = private.clock(), submitted_by = (select auth.uid()) where service_id = s.id;
  perform private.log_report(r, 'dikirim', null);
  -- LI-17: koordinator dulu. Wakil dan Penggerak hanya kalau tidak ada koordinator yang punya akun.
  select array_agg(user_id) into v_users from private.report_team(s) where post = 'koordinator' and user_id is not null;
  if v_users is null then
    select array_agg(user_id) into v_users from private.report_team(s) where post in ('wakil', 'penggerak');
  end if;
  perform private.tell_report(s, v_users, 'tanda_tangan', private.clock()::text, null, 48);
  perform private.wake_sender();
end $$;

-- p_strokes kosong berarti memakai tanda tangan yang sudah tersimpan.
-- Yang mengisi sendiri laporannya bisa langsung menandatangani, tanpa mengirimnya dulu.
create function public.sign_service_report(p_service_id uuid, p_version integer, p_strokes text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services := private.report_service(p_service_id, true);
  r public.service_reports := private.lock_report(p_service_id, p_version, '{draf,penyesuaian,menunggu}');
  v_user uuid := (select auth.uid());
  v_strokes text;
  v_name text;
begin
  perform private.check_report(s, r);
  if p_strokes is not null then
    insert into private.signatures (user_id, strokes) values (v_user, p_strokes) on conflict (user_id) do update set strokes = excluded.strokes;
  end if;
  select strokes into v_strokes from private.signatures where user_id = v_user;
  if v_strokes is null then
    raise exception 'tanda_tangan_belum_ada' using errcode = '22023';
  end if;
  select coalesce(h.name, p.full_name) into v_name from public.profiles p left join public.helpers h on h.id = p.helper_id where p.user_id = v_user;
  update public.service_reports set status = 'ditandatangani', signed_at = private.clock(), note = null,
    submitted_at = case when r.status = 'menunggu' then submitted_at else private.clock() end,
    submitted_by = case when r.status = 'menunggu' then submitted_by else v_user end,
    signer = jsonb_build_object('name', v_name, 'post', private.report_role(s), 'strokes', v_strokes)
  where service_id = s.id;
  perform private.log_report(r, 'ditandatangani', null);
end $$;

-- LI-8 dan LI-11. Pengirimnya boleh menarik kembali laporannya tanpa alasan selama belum ditandatangani.
create function public.adjust_service_report(p_service_id uuid, p_version integer, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services := private.report_service(p_service_id);
  r public.service_reports := private.lock_report(p_service_id, p_version, '{menunggu,ditandatangani}');
  v_note text := nullif(btrim(p_note), '');
begin
  if r.status = 'ditandatangani' then
    perform private.report_service(p_service_id, true);
  end if;
  if v_note is null and (r.status = 'ditandatangani' or r.submitted_by is distinct from (select auth.uid())) then
    raise exception 'alasan_belum_diisi' using errcode = '22023';
  end if;
  update public.service_reports set status = 'penyesuaian', note = v_note, version = version + 1, signed_at = null, signer = null where service_id = s.id;
  perform private.log_report(r, 'penyesuaian', v_note);
  if r.status = 'ditandatangani' then
    perform private.log('laporan_ibadah_dibuka', s.id::text, jsonb_build_object('nama', s.name, 'tanggal', s.service_date, 'alasan', v_note));
  end if;
  perform private.tell_report(s, array[r.submitted_by], 'penyesuaian', private.clock()::text, v_note, 48);
  perform private.wake_sender();
end $$;

-- LI-15
create function private.services_keep_signed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' or (old.name, old.service_date, old.start_time) is distinct from (new.name, new.service_date, new.start_time))
    and exists (select 1 from public.service_reports where service_id = old.id and status = 'ditandatangani') then
    raise exception 'laporan_sudah_ditandatangani' using errcode = '22023';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger services_keep_signed before update or delete on public.services
  for each row execute function private.services_keep_signed();

-- ---------- Koordinator, wakil, dan Penggerak (LI-9) ----------

create function public.report_post_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_reports();
  return jsonb_build_object(
    'services', (select coalesce(jsonb_agg(name order by start_time, position), '[]'::jsonb) from public.roster_blocks where special_date is null and not removed),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('service', r.service_name, 'post', r.post, 'helper_id', h.id, 'name', h.name,
        'reached', exists (select 1 from public.profiles p where p.helper_id = h.id and p.status = 'aktif')) order by lower(h.name)), '[]'::jsonb)
      from public.report_posts r join public.helpers h on h.id = r.helper_id)
  );
end $$;

create function public.set_report_posts(p_service_name text, p_koordinator uuid[], p_wakil uuid[], p_penggerak uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_all uuid[] := p_koordinator || p_wakil || p_penggerak;
begin
  perform private.require_reports();
  perform private.only_superadmin();
  if (select count(distinct id) from unnest(v_all) id) <> cardinality(v_all) then
    raise exception 'jabatan_dobel' using errcode = '22023';
  end if;
  delete from public.report_posts where lower(btrim(service_name)) = lower(btrim(p_service_name));
  insert into public.report_posts (service_name, post, helper_id)
  select btrim(p_service_name), post, id from (
    select 'koordinator' as post, unnest(p_koordinator) as id union all select 'wakil', unnest(p_wakil) union all select 'penggerak', unnest(p_penggerak)
  ) t;
  perform private.log('petugas_laporan_diubah', btrim(p_service_name), jsonb_build_object('nama',
    (select coalesce(jsonb_agg(jsonb_build_object('jabatan', r.post, 'nama', h.name)), '[]'::jsonb)
      from public.report_posts r join public.helpers h on h.id = r.helper_id where r.service_name = btrim(p_service_name))));
end $$;

-- ---------- Notifikasi (LI-16 dan LI-17) ----------

alter table public.notices drop constraint notices_kind_check;
alter table public.notices add constraint notices_kind_check check (kind in ('jadwal', 'besok', 'doa', 'laporan', 'coba'));
alter table public.notice_choices add column laporan boolean not null default true;

-- Setiap pengingat diberi waktu 6 jam, supaya tidak muncul lagi untuk laporan yang sudah lama lewat.
create function private.queue_report_reminders() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.services;
  r public.service_reports;
  v_now timestamptz := private.clock();
  v_users uuid[];
begin
  for s in
    select o.* from public.services o left join public.service_reports x on x.service_id = o.id
    where o.service_date >= private.today() - 1 and private.report_due(o) and coalesce(x.status, 'draf') = 'draf'
      and v_now >= private.report_closes(o) and v_now < private.report_closes(o) + interval '6 hours'
  loop
    select array_agg(user_id) into v_users from private.report_team(s) where post = 'pencatat' and user_id is not null;
    if v_users is null then
      select array_agg(user_id) into v_users from private.report_team(s) where post <> 'pencatat';
    end if;
    perform private.tell_report(s, v_users, 'belum', '', null, 6);
  end loop;
  for r in
    select * from public.service_reports x
    where status = 'menunggu'
      and v_now >= ((x.submitted_at at time zone 'Asia/Jakarta')::date + 1 + time '18:00') at time zone 'Asia/Jakarta'
      and v_now < ((x.submitted_at at time zone 'Asia/Jakarta')::date + 2)::timestamp at time zone 'Asia/Jakarta'
  loop
    select * into s from public.services where id = r.service_id;
    select array_agg(user_id) into v_users from private.report_team(s) where post <> 'pencatat';
    perform private.tell_report(s, v_users, 'belum_tanda_tangan', r.submitted_at::text, null, 6);
  end loop;
end $$;

create or replace function private.notice_tick() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.branch() = 'mdl' then
    perform private.queue_reminders();
    perform private.queue_report_reminders();
    delete from public.notices where created_at < private.clock() - interval '60 days';
    perform private.wake_sender();
  end if;
end $$;

create or replace function public.push_settings(p_endpoint text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_notices();
  return (
    select jsonb_build_object(
      'linked', exists (select 1 from public.profiles where user_id = me and helper_id is not null),
      'on', exists (select 1 from public.push_devices where user_id = me and endpoint = p_endpoint),
      'silent', coalesce((select silent from public.push_devices where user_id = me and endpoint = p_endpoint), false),
      'jadwal', coalesce(c.jadwal, true), 'besok', coalesce(c.besok, true), 'doa', coalesce(c.doa, true), 'laporan', coalesce(c.laporan, true))
    from (select (select auth.uid()) as me) m left join public.notice_choices c on c.user_id = me
  );
end $$;

drop function public.save_notice_choices(boolean, boolean, boolean);
create function public.save_notice_choices(p_jadwal boolean, p_besok boolean, p_doa boolean, p_laporan boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_notices();
  insert into public.notice_choices (user_id, jadwal, besok, doa, laporan) values ((select auth.uid()), p_jadwal, p_besok, p_doa, p_laporan)
  on conflict (user_id) do update set jadwal = excluded.jadwal, besok = excluded.besok, doa = excluded.doa, laporan = excluded.laporan;
end $$;

-- ---------- Format jadwal: Reguler VI juga dilaporkan ----------

alter function private.default_roster() rename to roster_januari_2027;
create function private.default_roster() returns void
language sql set search_path = ''
as $$
  select private.roster_januari_2027();
  insert into public.roster_rows (block_id, position, section, duty, name, note)
  select id, t.position, 'Laporan', 'Laporan', t.name, 'Membuat laporan ibadah'
  from public.roster_blocks, (values (45, 'Hitung Persembahan'), (46, 'Pencatat Laporan')) t(position, name)
  where roster_blocks.name = 'Ibadah Reguler VI' and special_date is null;
$$;

grant execute on function
  public.service_report(uuid),
  public.day_service_reports(date),
  public.service_report_rows(text),
  public.report_alerts(),
  public.save_service_report(uuid, integer, jsonb, bigint),
  public.submit_service_report(uuid, integer),
  public.sign_service_report(uuid, integer, text),
  public.adjust_service_report(uuid, integer, text),
  public.report_post_list(),
  public.set_report_posts(text, uuid[], uuid[], uuid[]),
  public.save_notice_choices(boolean, boolean, boolean, boolean)
  to authenticated;
