-- Aturan bisnis yang dijaga database, jadi tetap berlaku walaupun aplikasinya salah.
-- Pesan error berupa kode pendek; teks untuk petugas ada di src/text.

create function private.branch() returns text
language sql stable security definer set search_path = ''
as $$ select branch from public.app_settings $$;

-- Satu-satunya sumber waktu untuk aturan bisnis. Tes dan data contoh menggantinya dengan jam tetap.
create function private.clock() returns timestamptz
language sql stable set search_path = ''
as $$ select now() $$;

create function private.today() returns date
language sql stable set search_path = ''
as $$ select (private.clock() at time zone 'Asia/Jakarta')::date $$;

create function private.my_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where user_id = (select auth.uid()) and status = 'aktif' $$;

-- Untuk riwayat. null kalau akunnya sudah tidak ada.
create function private.staff_name(p_user uuid) returns text
language sql stable security definer set search_path = ''
as $$ select nickname from public.profiles where user_id = p_user $$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.my_role() is not null $$;

create function private.is_superadmin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.my_role() = 'superadmin', false) $$;

-- Jumlah akun yang menunggu disetujui. null untuk selain superadmin.
create function private.pending_accounts() returns integer
language sql stable security definer set search_path = ''
as $$ select case when private.is_superadmin() then (select count(*)::int from public.profiles where status = 'menunggu') end $$;

create function private.require_staff() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'tidak_punya_akses' using errcode = '42501';
  end if;
end $$;

create function private.log(p_action text, p_subject text, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (at, actor, actor_role, action, subject, detail)
  values (private.clock(), (select auth.uid()), private.my_role(), p_action, p_subject, p_detail)
$$;

create function private.active_period() returns text
language sql stable security definer set search_path = ''
as $$ select name from public.periods where is_active $$;

-- PR-4: kegiatan tanpa periode (MDL) tidak pernah terkunci.
create function private.is_locked(p_period text) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_period is not null and p_period is distinct from private.active_period() $$;

-- AB-1: dibuka 30 menit sebelum mulai, ditutup 1 jam 45 menit setelahnya.
create function private.is_open(p_date date, p_time time, p_at timestamptz) returns boolean
language sql stable set search_path = ''
as $$
  select p_at > start_at - interval '30 minutes' and p_at < start_at + interval '105 minutes'
  from (select (p_date + p_time) at time zone 'Asia/Jakarta' as start_at) s
$$;

-- PO-2
create function private.attendance_category(p_service_name text) returns text
language sql immutable set search_path = ''
as $$ select case when position('Menara Doa' in p_service_name) > 0 then 'menara_doa' else 'kehadiran' end $$;

-- PO-6: satu pintu untuk semua perubahan poin. Baris dikunci, jadi dua HP tidak saling menimpa (X-7).
-- PO-10: p_reason ikut dicatat bersama perubahan yang benar-benar terjadi. Absen biasa tidak memakai p_reason
-- karena waktu dan petugasnya sudah tersimpan di tabel attendance.
create function private.add_points(
  p_kid_ids text[], p_period text, p_category text, p_delta integer, p_reason text default null, p_service text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_period is null or coalesce(cardinality(p_kid_ids), 0) = 0 then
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

-- ---------- Anak ----------

-- AN-7 dan X-12
create function private.new_kid_id() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id text;
begin
  loop
    select string_agg(chr(65 + floor(random() * 26)::int), '') into v_id from generate_series(1, 4);
    v_id := v_id || '-' || lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.kids where id = v_id);
  end loop;
  return v_id;
end $$;

alter table public.kids alter column id set default private.new_kid_id();

create function private.kids_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.address := nullif(btrim(new.address), '');
  new.mobile := nullif(btrim(new.mobile), '');
  new.parent_name := nullif(btrim(new.parent_name), '');
  new.school := nullif(btrim(new.school), '');
  new.group_name := nullif(btrim(new.group_name), '');
  new.updated_at := now();
  -- AN-5
  if new.birth_date > private.today() then
    raise exception 'tanggal_lahir_di_masa_depan' using errcode = '22023';
  end if;
  -- AN-2. Grup lama yang tidak ada di pilihan dibiarkan sampai diganti (X-10).
  if new.group_name is not null
    and (tg_op = 'INSERT' or new.group_name is distinct from old.group_name)
    and (private.branch() <> 'arcadia' or new.group_name not in ('Champion', 'Joyful', 'Love', 'Warrior'))
  then
    raise exception 'grup_tidak_valid' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.id <> old.id then
    raise exception 'id_anak_tetap' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger kids_before_write before insert or update on public.kids
for each row execute function private.kids_before_write();

create function private.kids_after_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_columns jsonb;
begin
  if tg_op = 'DELETE' then
    perform private.log('anak_dihapus', old.id, jsonb_build_object('nama', old.name));
    return null;
  end if;
  -- Hanya nama kolomnya yang dicatat, supaya data pribadi anak tidak tersalin ke catatan.
  select jsonb_agg(n.key order by n.key) into v_columns
  from jsonb_each(to_jsonb(new)) n
  where n.value is distinct from to_jsonb(old) -> n.key and n.key <> 'updated_at';
  if v_columns is not null then
    perform private.log('anak_diubah', new.id, jsonb_build_object('kolom', v_columns));
  end if;
  return null;
end $$;
create trigger kids_after_update after update on public.kids
for each row execute function private.kids_after_change();
create trigger kids_after_delete after delete on public.kids
for each row execute function private.kids_after_change();

-- ---------- Kegiatan ----------

-- Belum dibuka absennya dan belum ada yang hadir.
create function private.can_move(s public.services) returns boolean
language sql stable security definer set search_path = ''
as $$
  select (s.service_date + s.start_time) at time zone 'Asia/Jakarta' - interval '30 minutes' >= private.clock()
    and not exists (select 1 from public.attendance where service_id = s.id)
$$;

create function private.services_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- KG-4 dan KG-5: periode ditentukan database, bukan kiriman aplikasi (X-5).
    if private.branch() = 'arcadia' then
      select name into new.period from public.periods where is_active for share;
      if new.period is null then
        raise exception 'periode_aktif_tidak_ada';
      end if;
    else
      new.period := null;
    end if;
  else
    -- PR-9: hanya tutup periode yang memindahkan kegiatan. Aplikasi tidak punya izin mengubah kolom period.
    if new.period is distinct from old.period and new.period = private.active_period() and private.can_move(old) then
      return new;
    end if;
    perform 1 from public.periods where name = old.period for share;
    if private.is_locked(old.period) then
      raise exception 'periode_terkunci';
    end if;
    new.period := old.period;
  end if;
  new.name := btrim(new.name);
  new.updated_at := now();
  return new;
end $$;
create trigger services_before_write before insert or update on public.services
for each row execute function private.services_before_write();

create function private.services_after_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_from text := private.attendance_category(old.name);
  v_to text := private.attendance_category(new.name);
  v_kids text[];
begin
  -- PO-4
  if v_from <> v_to and new.period is not null then
    select array_agg(kid_id) into v_kids from public.attendance where service_id = new.id;
    perform private.add_points(v_kids, new.period, v_from, -10, 'nama_kegiatan', new.name);
    perform private.add_points(v_kids, new.period, v_to, 10, 'nama_kegiatan', new.name);
  end if;
  if (old.name, old.service_date, old.start_time) = (new.name, new.service_date, new.start_time) then
    return null;
  end if;
  perform private.log('kegiatan_diubah', new.id::text, jsonb_build_object(
    'dari', jsonb_build_object('nama', old.name, 'tanggal', old.service_date, 'jam', old.start_time),
    'menjadi', jsonb_build_object('nama', new.name, 'tanggal', new.service_date, 'jam', new.start_time)));
  return null;
end $$;
create trigger services_after_update after update on public.services
for each row execute function private.services_after_update();

create function private.services_before_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_kids text[];
begin
  perform 1 from public.periods where name = old.period for share;
  if private.is_locked(old.period) then
    raise exception 'periode_terkunci';
  end if;
  -- KG-9
  select array_agg(kid_id) into v_kids from public.attendance where service_id = old.id;
  perform private.add_points(v_kids, old.period, private.attendance_category(old.name), -10, 'hapus_kegiatan', old.name);
  perform private.log('kegiatan_dihapus', old.id::text, jsonb_build_object(
    'nama', old.name, 'tanggal', old.service_date, 'jam', old.start_time, 'jumlah_hadir', coalesce(cardinality(v_kids), 0)));
  return old;
end $$;
create trigger services_before_delete before delete on public.services
for each row execute function private.services_before_delete();

-- ---------- Absen ----------

-- p_seconds_ago: berapa detik lalu absen dilakukan di HP. Dipakai antrean saat internet putus,
-- dan membuat jam HP yang salah tidak berpengaruh.
create function public.record_attendance(p_service_id uuid, p_kid_id text, p_method text, p_seconds_ago integer default 0)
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
  if not private.is_open(v_service.service_date, v_service.start_time, v_at) then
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

-- AB-9 dan PO-3. Mengembalikan false kalau absennya memang sudah tidak ada.
create function public.cancel_attendance(p_service_id uuid, p_kid_id text) returns boolean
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
  delete from public.attendance where service_id = p_service_id and kid_id = p_kid_id;
  if not found then
    return false;
  end if;
  perform private.add_points(array[p_kid_id], v_service.period, private.attendance_category(v_service.name), -10, 'batal_absen', v_service.name);
  perform private.log('absen_dibatalkan', p_kid_id, jsonb_build_object('kegiatan', v_service.id, 'nama_kegiatan', v_service.name));
  return true;
end $$;

-- ---------- Poin dan periode ----------

create function private.require_points_open(p_kid_id text, p_period text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  perform 1 from public.periods where name = p_period and is_active for share;
  if not found then
    raise exception 'periode_terkunci';
  end if;
  if not exists (select 1 from public.kids where id = p_kid_id) then
    raise exception 'anak_tidak_ditemukan';
  end if;
end $$;

-- PO-5
create function public.adjust_points(p_kid_id text, p_period text, p_category text, p_delta integer)
returns public.kid_points
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.kid_points;
begin
  perform private.require_points_open(p_kid_id, p_period);
  if p_delta is null or p_delta not in (-10, 10)
    or p_category is null or p_category not in ('kehadiran', 'menara_doa', 'hafalan', 'jiwa_baru', 'aktivitas')
  then
    raise exception 'perubahan_poin_tidak_valid' using errcode = '22023';
  end if;
  perform private.add_points(array[p_kid_id], p_period, p_category, p_delta, 'manual');
  select * into v_row from public.kid_points where kid_id = p_kid_id and period = p_period;
  return v_row;
end $$;

-- PO-7 dan PO-8
create function public.set_gemar(p_kid_id text, p_period text, p_gemar text)
returns public.kid_points
language plpgsql security definer set search_path = ''
as $$
declare
  v_before text;
  v_row public.kid_points;
begin
  perform private.require_points_open(p_kid_id, p_period);
  insert into public.kid_points (kid_id, period) values (p_kid_id, p_period) on conflict do nothing;
  select gemar into v_before from public.kid_points where kid_id = p_kid_id and period = p_period for update;
  update public.kid_points set gemar = p_gemar where kid_id = p_kid_id and period = p_period returning * into v_row;
  if v_before is distinct from p_gemar then
    perform private.log('gemar_diubah', p_kid_id, jsonb_build_object('periode', p_period, 'dari', v_before, 'menjadi', p_gemar));
  end if;
  return v_row;
end $$;

-- PR-2
create function private.next_period(p_period text) returns text
language sql immutable set search_path = ''
as $$
  select (left(p_period, 4)::int + 1)::text || '-' || lpad(((left(p_period, 4)::int + 2) % 100)::text, 2, '0')
$$;

-- AK-6. Nama periode wajib dikirim supaya dua kali tekan tidak menutup dua periode.
create function public.close_period(p_period text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_next text := private.next_period(p_period);
  v_moved integer;
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  -- Menunggu absen dan poin yang sedang disimpan HP lain, lalu mengunci periodenya.
  update public.periods set is_active = false, closed_at = private.clock() where name = p_period and is_active;
  if not found then
    raise exception 'periode_sudah_ditutup';
  end if;
  -- PR-8
  if exists (
    select 1 from public.services where period = p_period and private.is_open(service_date, start_time, private.clock())
  ) then
    raise exception 'absen_masih_dibuka';
  end if;
  insert into public.periods (name, is_active, opened_at) values (v_next, true, private.clock());
  -- PR-9: tanpa ini, kegiatan mendatang terkunci dan tidak bisa dibuat ulang karena KG-10.
  update public.services s set period = v_next where s.period = p_period and private.can_move(s);
  get diagnostics v_moved = row_count;
  perform private.log('periode_ditutup', p_period, jsonb_build_object('periode_baru', v_next, 'kegiatan_pindah', v_moved));
  return v_next;
end $$;

-- Dipanggil layar login untuk memastikan aplikasi dan database milik cabang yang sama.
create function public.app_branch() returns text
language sql stable security definer set search_path = ''
as $$ select private.branch() $$;

-- Dijalankan sekali saat database dibuat. Contoh: select private.setup_branch('arcadia', '2025-26', 'nama@gmail.com');
-- AK-12: pemilik email itu langsung menjadi superadmin begitu mengisi data diri.
create function private.setup_branch(p_branch text, p_active_period text, p_superadmin_email text) returns void
language plpgsql set search_path = ''
as $$
begin
  if (p_branch = 'arcadia') is distinct from (p_active_period is not null) then
    raise exception 'Arcadia wajib punya periode aktif, MDL tidak memakai periode';
  end if;
  if coalesce(p_superadmin_email, '') not like '%@%' then
    raise exception 'Email Google superadmin pertama wajib diisi';
  end if;
  insert into public.app_settings (branch) values (p_branch);
  insert into private.first_superadmin (email) values (lower(btrim(p_superadmin_email)));
  if p_active_period is not null then
    insert into public.periods (name, is_active) values (p_active_period, true);
  end if;
  if p_branch = 'mdl' then
    perform private.default_roster();
  end if;
end $$;
