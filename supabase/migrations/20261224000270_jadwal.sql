-- Pembina di kedua cabang, dan jadwal pelayanannya di MDL.
-- Formatnya mengikuti spreadsheet jadwal bulanan: setiap ibadah punya daftar tugas, setiap tugas diisi nama per tanggal.

create table public.helpers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  mobile text check (mobile ~ '^[0-9]+$'),
  birth_date date check (birth_date >= date '1930-01-01'),
  duties text[] not null default '{}',
  teams text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- PB-2: di jadwal hanya nama yang terlihat, jadi harus bisa dibedakan.
create unique index helpers_no_duplicate on public.helpers (lower(btrim(name)));

create table public.roster_blocks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  start_time time(0) not null,
  team text,
  -- JD-6: terisi untuk hari khusus seperti Natal. Kosong untuk format hari Minggu.
  special_date date,
  position integer not null,
  -- JD-8: tidak dipakai lagi, tetapi masih punya jadwal lama.
  removed boolean not null default false
);
create index roster_blocks_special on public.roster_blocks (special_date) where special_date is not null;

create table public.roster_rows (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.roster_blocks (id) on delete cascade,
  section text not null check (btrim(section) <> ''),
  name text not null check (btrim(name) <> ''),
  note text,
  duty text,
  position integer not null,
  removed boolean not null default false
);
create index roster_rows_by_block on public.roster_rows (block_id, position);

create table public.roster_days (
  day date primary key,
  title text,
  dress_code text,
  note text
);

create table public.roster_entries (
  id bigint generated always as identity primary key,
  row_id uuid not null references public.roster_rows (id) on delete cascade,
  day date not null,
  -- PB-4: pembina yang pernah dijadwalkan tidak bisa dihapus.
  helper_id uuid constraint roster_entries_helper references public.helpers (id) on delete restrict,
  -- JD-2: untuk petugas di luar daftar pembina, misalnya "anak".
  other_name text check (btrim(other_name) <> ''),
  check ((helper_id is null) <> (other_name is null)),
  unique (row_id, day, helper_id)
);
create index roster_entries_by_day on public.roster_entries (day);
create index roster_entries_by_helper on public.roster_entries (helper_id, day);

create table public.helper_leaves (
  helper_id uuid not null references public.helpers (id) on delete cascade,
  day date not null,
  primary key (helper_id, day)
);
create index helper_leaves_by_day on public.helper_leaves (day);

-- JD-11: jadwal satu bulan baru terlihat kakak pembina setelah diterbitkan superadmin.
create table public.roster_publications (
  month date primary key check (extract(day from month) = 1),
  published_at timestamptz not null,
  -- Sidik tugas setiap pembina waktu terakhir dikabari. Kalau berbeda dengan sekarang, jadwalnya berubah.
  told jsonb not null default '{}'
);

create function private.is_published(p_day date) returns boolean
language sql stable set search_path = ''
as $$ select exists (select 1 from public.roster_publications where month = date_trunc('month', p_day::timestamp)::date) $$;

create function private.clean_list(p_items text[]) returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(item order by first), '{}')
  from (select btrim(i) as item, min(n) as first from unnest(p_items) with ordinality u(i, n) where btrim(i) <> '' group by 1) s
$$;

create function private.helpers_before_write() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.duties := private.clean_list(new.duties);
  new.teams := private.clean_list(new.teams);
  new.updated_at := private.clock();
  if new.birth_date > private.today() then
    raise exception 'tanggal_lahir_di_masa_depan' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger helpers_before_write before insert or update on public.helpers
  for each row execute function private.helpers_before_write();

create function private.helpers_after_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.log('pembina_dihapus', old.id::text, jsonb_build_object('nama', old.name));
  return null;
end $$;
create trigger helpers_after_delete after delete on public.helpers
  for each row execute function private.helpers_after_delete();

-- AK-7: semua perubahan jadwal lewat fungsi di bawah, dan setiap fungsi memanggil ini dulu.
create function private.require_roster_editor() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  if private.branch() <> 'mdl' then
    raise exception 'jadwal_tidak_tersedia' using errcode = '22023';
  end if;
end $$;

create function private.is_special_day(p_day date) returns boolean
language sql stable set search_path = ''
as $$ select exists (select 1 from public.roster_blocks where special_date = p_day) $$;

-- JD-1 dan JD-6: format mingguan berlaku setiap hari Minggu, kecuali hari itu punya jadwal khusus.
create function private.is_regular_day(p_day date) returns boolean
language sql stable set search_path = ''
as $$ select extract(isodow from p_day) = 7 and not private.is_special_day(p_day) $$;

create function private.block_json(b public.roster_blocks, p_first date, p_last date) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'name', b.name, 'time', to_char(b.start_time, 'HH24:MI'), 'team', b.team, 'special_date', b.special_date, 'removed', b.removed,
    'rows', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'section', r.section, 'name', r.name, 'note', r.note, 'duty', r.duty, 'removed', r.removed) order by r.position), '[]'::jsonb)
      from public.roster_rows r
      where r.block_id = b.id
        and (not r.removed or exists (select 1 from public.roster_entries e where e.row_id = r.id and e.day between p_first and p_last))
    )
  )
$$;

-- Satu bulan jadwal. Nomor HP dan tanggal lahir pembina sengaja tidak ikut, karena hasilnya disimpan di HP.
create function public.roster_month(p_month text) returns jsonb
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
    'published_at', (select published_at from public.roster_publications, bounds where month = first),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'special', private.is_special_day(d.day), 'title', i.title, 'dress_code', i.dress_code, 'note', i.note,
        'leaves', (select coalesce(jsonb_agg(l.helper_id), '[]'::jsonb) from public.helper_leaves l where l.day = d.day)
      ) order by d.day), '[]'::jsonb)
      from days d left join public.roster_days i on i.day = d.day),
    'blocks', (select coalesce(jsonb_agg(private.block_json(b, first, last) order by b.special_date nulls first, b.start_time, b.position), '[]'::jsonb)
      from public.roster_blocks b, bounds
      where b.special_date between first and last
        or (b.special_date is null and (not b.removed
          or exists (select 1 from entries e join public.roster_rows r on r.id = e.row_id where r.block_id = b.id)))),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
      'row_id', row_id, 'day', day, 'helper_id', helper_id, 'other_name', other_name) order by id), '[]'::jsonb) from entries),
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'active', active, 'duties', to_jsonb(duties), 'teams', to_jsonb(teams)) order by lower(name)), '[]'::jsonb)
      from public.helpers)
  )
$$;

create function public.helper_detail(p_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'helper', jsonb_build_object('id', h.id, 'name', h.name, 'mobile', h.mobile, 'birth_date', h.birth_date,
      'duties', to_jsonb(h.duties), 'teams', to_jsonb(h.teams), 'active', h.active),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', e.day, 'service', b.name, 'time', to_char(b.start_time, 'HH24:MI'), 'task', r.name, 'note', r.note) order by e.day, b.start_time, r.position), '[]'::jsonb)
      from public.roster_entries e
      join public.roster_rows r on r.id = e.row_id
      join public.roster_blocks b on b.id = r.block_id
      where e.helper_id = h.id and e.day >= private.today()),
    'leaves', (select coalesce(jsonb_agg(l.day order by l.day), '[]'::jsonb)
      from public.helper_leaves l where l.helper_id = h.id and l.day >= private.today())
  )
  from public.helpers h where h.id = p_id
$$;

-- JD-2: mengganti seluruh isi satu tugas di satu tanggal.
create function public.set_roster_cell(p_row_id uuid, p_day date, p_helper_ids uuid[], p_other_names text[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_special date;
begin
  perform private.require_roster_editor();
  select b.special_date into v_special
  from public.roster_rows r join public.roster_blocks b on b.id = r.block_id
  where r.id = p_row_id for update of r;
  if not found then
    raise exception 'tugas_dihapus';
  end if;
  if (v_special is null and not private.is_regular_day(p_day)) or v_special <> p_day then
    raise exception 'tanggal_jadwal_tidak_cocok' using errcode = '22023';
  end if;
  -- PB-3: yang tidak aktif boleh tetap ada kalau sudah tercatat, tetapi tidak bisa ditambahkan.
  if exists (
    select 1 from public.helpers h where h.id = any (p_helper_ids) and not h.active
      and not exists (select 1 from public.roster_entries e where e.row_id = p_row_id and e.day = p_day and e.helper_id = h.id)
  ) then
    raise exception 'pembina_tidak_aktif' using errcode = '22023';
  end if;
  delete from public.roster_entries where row_id = p_row_id and day = p_day;
  insert into public.roster_entries (row_id, day, helper_id)
  select p_row_id, p_day, id from (select id, min(n) as n from unnest(p_helper_ids) with ordinality u(id, n) group by id) s order by n;
  insert into public.roster_entries (row_id, day, other_name)
  select p_row_id, p_day, unnest(private.clean_list(p_other_names));
end $$;

-- JD-5: hanya mengisi yang masih kosong. Pembina yang izin atau tidak aktif dilewati.
create function public.copy_roster_day(p_from date, p_to date, p_block_id uuid default null) returns integer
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
      and coalesce(h.active, true)
      and not exists (select 1 from public.helper_leaves l where l.helper_id = e.helper_id and l.day = p_to)
      and not exists (select 1 from public.roster_entries t where t.row_id = e.row_id and t.day = p_to)
    order by e.id
    returning row_id
  )
  select count(distinct row_id) into v_filled from copied;
  return v_filled;
end $$;

create function public.save_roster_day(p_day date, p_title text, p_dress_code text, p_note text, p_leaves uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  insert into public.roster_days (day, title, dress_code, note)
  values (p_day, nullif(btrim(p_title), ''), nullif(btrim(p_dress_code), ''), nullif(btrim(p_note), ''))
  on conflict (day) do update set title = excluded.title, dress_code = excluded.dress_code, note = excluded.note;
  delete from public.helper_leaves where day = p_day;
  insert into public.helper_leaves (helper_id, day) select distinct id, p_day from unnest(p_leaves) as id;
end $$;

-- JD-6: hari khusus mulai dari salinan format mingguan. Nama yang sudah dijadwalkan di tanggal itu ikut pindah.
create function public.add_special_day(p_day date, p_title text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_block public.roster_blocks;
  v_row public.roster_rows;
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
    insert into public.roster_blocks (name, start_time, team, special_date, position)
    values (v_block.name, v_block.start_time, v_block.team, p_day, v_block.position) returning id into v_new_block;
    for v_row in select * from public.roster_rows where block_id = v_block.id and not removed loop
      insert into public.roster_rows (block_id, section, name, note, duty, position)
      values (v_new_block, v_row.section, v_row.name, v_row.note, v_row.duty, v_row.position) returning id into v_new_row;
      update public.roster_entries set row_id = v_new_row where row_id = v_row.id and day = p_day;
    end loop;
  end loop;
  insert into public.roster_days (day, title) values (p_day, btrim(p_title))
  on conflict (day) do update set title = excluded.title;
end $$;

create function public.remove_special_day(p_day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  if not private.is_special_day(p_day) then
    raise exception 'sudah_tidak_ada';
  end if;
  perform private.log('hari_khusus_dihapus', p_day::text, jsonb_build_object('nama', (select title from public.roster_days where day = p_day)));
  delete from public.roster_blocks where special_date = p_day;
  update public.roster_days set title = null where day = p_day;
end $$;

-- p_id null berarti ibadah baru. p_copy_from menyalin daftar tugas ibadah lain, tanpa nama petugasnya.
create function public.save_roster_block(
  p_id uuid, p_name text, p_time time, p_team text, p_special_date date default null, p_copy_from uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform private.require_roster_editor();
  if p_id is not null then
    update public.roster_blocks set name = btrim(p_name), start_time = p_time, team = nullif(btrim(p_team), '') where id = p_id;
    if not found then
      raise exception 'sudah_tidak_ada';
    end if;
    return p_id;
  end if;
  insert into public.roster_blocks (name, start_time, team, special_date, position)
  values (btrim(p_name), p_time, nullif(btrim(p_team), ''), p_special_date, (select coalesce(max(position), 0) + 1 from public.roster_blocks))
  returning id into v_id;
  insert into public.roster_rows (block_id, section, name, note, duty, position)
  select v_id, section, name, note, duty, position from public.roster_rows where block_id = p_copy_from and not removed;
  return v_id;
end $$;

create function public.save_roster_row(p_id uuid, p_block_id uuid, p_section text, p_name text, p_note text, p_duty text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_section text := btrim(p_section);
  v_before text;
  v_position integer;
begin
  perform private.require_roster_editor();
  perform 1 from public.roster_blocks where id = p_block_id for update;
  if not found then
    raise exception 'sudah_tidak_ada';
  end if;
  if p_id is not null then
    select section into v_before from public.roster_rows where id = p_id and block_id = p_block_id;
    if not found then
      raise exception 'sudah_tidak_ada';
    end if;
  end if;
  -- Tugas baru, atau yang pindah bagian, ditaruh paling bawah di bagiannya.
  if v_before is distinct from v_section then
    select max(position) + 1 into v_position from public.roster_rows
    where block_id = p_block_id and section = v_section and not removed and id is distinct from p_id;
    if v_position is null then
      select coalesce(max(position), 0) + 1 into v_position from public.roster_rows where block_id = p_block_id;
    end if;
    update public.roster_rows set position = position + 1 where block_id = p_block_id and position >= v_position;
  end if;
  if p_id is null then
    insert into public.roster_rows (block_id, section, name, note, duty, position)
    values (p_block_id, v_section, btrim(p_name), nullif(btrim(p_note), ''), nullif(btrim(p_duty), ''), v_position) returning id into v_id;
  else
    update public.roster_rows set section = v_section, name = btrim(p_name), note = nullif(btrim(p_note), ''), duty = nullif(btrim(p_duty), ''),
      position = coalesce(v_position, position) where id = p_id;
  end if;
  return v_id;
end $$;

create function public.move_roster_row(p_id uuid, p_up boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.roster_rows;
  v_other public.roster_rows;
begin
  perform private.require_roster_editor();
  select * into v_row from public.roster_rows where id = p_id;
  if not found then
    raise exception 'sudah_tidak_ada';
  end if;
  perform 1 from public.roster_blocks where id = v_row.block_id for update;
  select * into v_other from public.roster_rows
  where block_id = v_row.block_id and section = v_row.section and not removed
    and case when p_up then position < v_row.position else position > v_row.position end
  order by case when p_up then -position else position end limit 1;
  if found then
    update public.roster_rows set position = v_other.position where id = v_row.id;
    update public.roster_rows set position = v_row.position where id = v_other.id;
  end if;
end $$;

-- JD-8: jadwal mulai hari ini ikut terhapus. Yang sudah lewat tetap tersimpan, dan barisnya hanya terlihat di bulan itu.
create function public.remove_roster_row(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  delete from public.roster_entries where row_id = p_id and day >= private.today();
  update public.roster_rows set removed = true where id = p_id;
  if not found then
    raise exception 'sudah_tidak_ada';
  end if;
  delete from public.roster_rows r where id = p_id and not exists (select 1 from public.roster_entries e where e.row_id = r.id);
end $$;

create function public.remove_roster_block(p_id uuid) returns void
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
  delete from public.roster_blocks b where id = p_id
    and not exists (select 1 from public.roster_entries e join public.roster_rows r on r.id = e.row_id where r.block_id = b.id);
end $$;

-- Format awal MDL, disalin dari lembar Januari 2027. Superadmin bisa mengubahnya di aplikasi.
create function private.default_roster() returns void
language sql set search_path = ''
as $$
  insert into public.roster_blocks (name, start_time, team, position) values
    ('Ibadah Reguler I', '07:30', 'Pasukan 1', 1),
    ('Ibadah Reguler II', '09:30', 'Pasukan 2', 2),
    ('English Service II', '09:30', 'English Service', 3),
    ('Ibadah Reguler III', '11:30', 'Pasukan 3', 4),
    ('English Service III', '11:30', 'English Service', 5),
    ('Ibadah Reguler IV', '13:30', 'Pasukan 4', 6),
    ('Ibadah Reguler V', '16:30', 'Pasukan 5', 7),
    ('Ibadah Reguler VI', '18:30', null, 8);
  insert into public.roster_rows (block_id, position, section, duty, name, note)
  select b.id, t.position, t.section, t.duty, t.name, t.note
  from (values
    (1, '{1,2,4,6,7,8}'::int[], 'Persiapan', 'Doa', 'Doper', 'Memimpin doa persiapan'),
    (2, '{1,2,4,7}', 'Persiapan', 'Perlengkapan', 'Perlengkapan 1', 'Kantong persembahan, aktivitas'),
    (3, '{1,2,4,7}', 'Persiapan', 'Perlengkapan', 'Perlengkapan 2', 'Proyektor/TV per kelas'),
    (4, '{6}', 'Persiapan', 'Perlengkapan', 'Perlengkapan', 'Kantong persembahan, aktivitas, proyektor/TV per kelas'),
    (5, '{1,2,4,6,7}', 'Persiapan', 'Soundman', 'Soundman', 'Sound, mic, alat musik, proyektor'),
    (6, '{1,2,3,4,5,6,7}', 'Persiapan', 'Media', 'Media', 'Komputer, EW'),
    (7, '{1,2,4,6,7}', 'Ibadah', 'Doa', 'Pendoa 1', 'Masuk ruang doa'),
    (8, '{1,2,4,6,7}', 'Ibadah', 'Doa', 'Pendoa 2', 'Mengajak anak berdoa keliling'),
    (9, '{1,2,4}', 'Ibadah', 'Usher', 'Usher 1', 'Usher ibadah raya'),
    (10, '{1,2,4}', 'Ibadah', 'Usher', 'Usher 2', 'Absensi'),
    (11, '{1,2,4}', 'Ibadah', 'Usher', 'Usher 3', 'Membagikan amplop'),
    (12, '{6,7}', 'Ibadah', 'Usher', 'Usher 1', 'Absensi'),
    (13, '{6,7}', 'Ibadah', 'Usher', 'Usher 2', 'Membagikan amplop'),
    (14, '{3,5}', 'Ibadah', 'Usher', 'Usher', 'Membagikan amplop'),
    (15, '{1,2,4,6,7,8}', 'PW', 'WL', 'WL 1', 'Memimpin pujian penyembahan'),
    (16, '{1,2,4,6,7,8}', 'PW', 'WL', 'WL 2', 'Memimpin pujian penyembahan'),
    (17, '{3,5}', 'PW', 'WL', 'WL', 'Memimpin pujian penyembahan'),
    (18, '{1}', 'PW', 'Singer', 'Singer', 'Mendukung pujian penyembahan'),
    (19, '{1,2,3,4,5,6,7,8}', 'PW', 'Pemusik', 'Pemusik', 'Mengiringi musik'),
    (20, '{2,4}', 'Pengajaran', 'Firman', 'Kelas Batita', 'Pembawa firman'),
    (21, '{2,4}', 'Pengajaran', 'Asisten', 'Asisten Kelas Batita', 'Absensi, catat nama, jumlah, aktivitas'),
    (22, '{2}', 'Pengajaran', 'Firman', 'Kelas Balita (TK A dan TK B)', 'Pembawa firman'),
    (23, '{4}', 'Pengajaran', 'Firman', 'Kelas Balita (TK A)', 'Pembawa firman'),
    (24, '{2,4}', 'Pengajaran', 'Asisten', 'Asisten Kelas Balita', 'Absensi, catat nama, jumlah, aktivitas'),
    (25, '{1,3,5,6,7}', 'Pengajaran', 'Firman', 'Kelas Kecil', 'Pembawa firman'),
    (26, '{1}', 'Pengajaran', 'Asisten', 'Asisten Kelas Kecil 1', 'Aktivitas'),
    (27, '{1}', 'Pengajaran', 'Asisten', 'Asisten Kelas Kecil 2', 'Absensi, catat nama, jumlah'),
    (28, '{3,5}', 'Pengajaran', 'Asisten', 'Asisten Kelas Kecil', 'Absensi, catat nama, jumlah'),
    (29, '{6,7}', 'Pengajaran', 'Asisten', 'Asisten Kelas Kecil', 'Aktivitas'),
    (30, '{2,4}', 'Pengajaran', 'Firman', 'Kelas Pratama 1-2', 'Pembawa firman'),
    (31, '{7}', 'Pengajaran', 'Firman', 'Kelas Pratama', 'Pembawa firman'),
    (32, '{2,4,7}', 'Pengajaran', 'Asisten', 'Asisten Kelas Pratama', 'Absensi, catat nama, jumlah, aktivitas'),
    (33, '{2,4}', 'Pengajaran', 'Firman', 'Kelas Madya 3-4', 'Pembawa firman'),
    (34, '{2,4}', 'Pengajaran', 'Asisten', 'Asisten Kelas Madya 3-4', 'Absensi, catat nama, jumlah, aktivitas'),
    (35, '{2,4}', 'Pengajaran', 'Firman', 'Kelas Madya 5-6', 'Pembawa firman'),
    (36, '{2,4}', 'Pengajaran', 'Asisten', 'Asisten Kelas Madya 5-6', 'Absensi, catat nama, jumlah, aktivitas'),
    (37, '{7}', 'Pengajaran', 'Firman', 'Kelas Madya', 'Pembawa firman'),
    (38, '{7}', 'Pengajaran', 'Asisten', 'Asisten Kelas Madya', 'Absensi, catat nama, jumlah, aktivitas'),
    (39, '{1,3,5,6}', 'Pengajaran', 'Firman', 'Kelas Besar', 'Pembawa firman'),
    (40, '{1}', 'Pengajaran', 'Asisten', 'Asisten Kelas Besar', 'Absensi, catat nama, jumlah, aktivitas'),
    (41, '{3,5}', 'Pengajaran', 'Asisten', 'Asisten Kelas Besar', 'Absensi, catat nama, jumlah'),
    (42, '{6}', 'Pengajaran', 'Asisten', 'Asisten Kelas Besar', 'Aktivitas'),
    (43, '{8}', 'Pengajaran', 'Firman', 'Firman', 'Pembawa firman'),
    (44, '{8}', 'Pengajaran', 'Asisten', 'Asisten', 'Aktivitas'),
    (45, '{1,2,3,4,5,6,7}', 'Laporan', 'Laporan', 'Hitung Persembahan', 'Membuat laporan ibadah'),
    (46, '{1,2,3,4,5,7}', 'Laporan', 'Laporan', 'Pencatat Laporan', 'Membuat laporan ibadah'),
    (47, '{6}', 'Laporan', 'Laporan', 'Pencatat Laporan, Dokumentasi', 'Membuat laporan ibadah')
  ) as t(position, blocks, section, duty, name, note)
  join public.roster_blocks b on b.position = any (t.blocks) and b.special_date is null;
$$;
