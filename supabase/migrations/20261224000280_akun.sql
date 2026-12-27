-- Akun kakak pembina. Masuk memakai akun Google, mengisi data diri, lalu menunggu disetujui superadmin.

-- PB-6: satu data pembina untuk satu akun. Dipakai Jadwal saya.
alter table public.profiles add column helper_id uuid
  constraint profiles_one_per_helper unique references public.helpers (id) on delete set null;

-- AK-12: diisi setup_branch. Dipakai sekali, waktu cabang belum punya superadmin.
create table private.first_superadmin (
  email text primary key
);

create function private.require_superadmin() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Dikunci supaya dua superadmin yang saling menurunkan tidak menyisakan cabang tanpa superadmin.
  perform 1 from public.profiles where role = 'superadmin' order by user_id for update;
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
end $$;

-- Aplikasi selalu menulis "Kak" di depannya.
create function private.clean_nickname(p_text text) returns text
language sql immutable set search_path = ''
as $$ select regexp_replace(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), '^kak(ak)?( |$)', '', 'i') $$;

-- null berarti akun Google ini belum pernah mengisi data diri.
create function public.my_account() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', status, 'role', role, 'full_name', full_name, 'nickname', nickname, 'birth_date', birth_date,
    'address', address, 'welcomed', welcomed_at is not null)
  from public.profiles where user_id = (select auth.uid())
$$;

-- AK-9. Selama masih menunggu, datanya bisa dikirim ulang.
create function public.register_account(p_full_name text, p_nickname text, p_birth_date date, p_address text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_first boolean;
begin
  -- Email dari jalur masuk lain tidak bisa dipercaya sebagai milik orangnya.
  if not exists (select 1 from auth.users where id = v_user and raw_app_meta_data -> 'providers' = '["google"]'::jsonb) then
    raise exception 'bukan_akun_google' using errcode = '42501';
  end if;
  if btrim(coalesce(p_full_name, '')) = '' or coalesce(private.clean_nickname(p_nickname), '') = ''
    or p_birth_date is null or btrim(coalesce(p_address, '')) = '' then
    raise exception 'data_diri_belum_lengkap' using errcode = '22023';
  end if;
  if p_birth_date > private.today() then
    raise exception 'tanggal_lahir_di_masa_depan' using errcode = '22023';
  end if;

  v_first := exists (
      select 1 from auth.users u join private.first_superadmin f on f.email = lower(u.email) where u.id = v_user
    ) and not exists (select 1 from public.profiles where role = 'superadmin' and status = 'aktif');
  insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address, requested_at, approved_at)
  values (
    v_user, case when v_first then 'superadmin' else 'pembina' end::public.app_role,
    case when v_first then 'aktif' else 'menunggu' end::public.account_status,
    btrim(regexp_replace(p_full_name, '\s+', ' ', 'g')), private.clean_nickname(p_nickname), p_birth_date, btrim(p_address),
    private.clock(), case when v_first then private.clock() end)
  on conflict (user_id) do update set
    full_name = excluded.full_name, nickname = excluded.nickname, birth_date = excluded.birth_date, address = excluded.address
    where profiles.status = 'menunggu';
  if not found then
    raise exception 'akun_sudah_terdaftar' using errcode = '22023';
  end if;
end $$;

-- Halaman sambutan hanya muncul sekali untuk setiap akun, di HP mana pun.
create function public.finish_welcome() returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set welcomed_at = private.clock()
  where user_id = (select auth.uid()) and status = 'aktif' and welcomed_at is null
$$;

-- AK-13: email dan alamat pembina hanya keluar lewat fungsi ini.
create function public.account_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.user_id, 'me', p.user_id = (select auth.uid()), 'status', p.status, 'role', p.role, 'email', u.email,
      'full_name', p.full_name, 'nickname', p.nickname, 'birth_date', p.birth_date, 'address', p.address,
      'requested_at', p.requested_at, 'approved', p.approved_at is not null, 'helper_id', p.helper_id, 'helper_name', h.name
    ) order by lower(p.full_name), p.user_id), '[]'::jsonb)
    from public.profiles p join auth.users u on u.id = p.user_id left join public.helpers h on h.id = p.helper_id
  );
end $$;

-- AK-9 dan PB-6. p_helper_id kosong berarti dibuatkan data pembina baru dengan nama p_helper_name.
create function public.approve_account(p_id uuid, p_role public.app_role, p_helper_id uuid, p_helper_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_account public.profiles;
  v_helper uuid := p_helper_id;
begin
  perform private.require_superadmin();
  select * into v_account from public.profiles where user_id = p_id and status = 'menunggu' for update;
  if not found then
    raise exception 'data_berubah' using errcode = '22023';
  end if;
  if v_helper is null then
    insert into public.helpers (name, birth_date) values (p_helper_name, v_account.birth_date) returning id into v_helper;
  else
    update public.helpers set birth_date = coalesce(birth_date, v_account.birth_date) where id = v_helper;
    if not found then
      raise exception 'sudah_tidak_ada' using errcode = '22023';
    end if;
  end if;
  update public.profiles set status = 'aktif', role = p_role, helper_id = v_helper, approved_at = private.clock() where user_id = p_id;
  perform private.log('akun_disetujui', p_id::text, jsonb_build_object('nama', v_account.full_name, 'peran', p_role));
end $$;

-- AK-10
create function public.change_account(p_id uuid, p_role public.app_role, p_helper_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_account public.profiles;
begin
  perform private.require_superadmin();
  select * into v_account from public.profiles where user_id = p_id and status = 'aktif' for update;
  if not found then
    raise exception 'data_berubah' using errcode = '22023';
  end if;
  if p_role <> v_account.role and p_id = (select auth.uid()) then
    raise exception 'akun_sendiri' using errcode = '22023';
  end if;
  update public.profiles set role = p_role, helper_id = p_helper_id where user_id = p_id;
  if p_role <> v_account.role then
    perform private.log('peran_diubah', p_id::text, jsonb_build_object('nama', v_account.full_name, 'dari', v_account.role, 'menjadi', p_role));
  end if;
end $$;

-- AK-11: dipakai untuk menolak permintaan dan untuk mencabut akses. Riwayat yang mencatat namanya tetap utuh.
create function public.set_account_open(p_id uuid, p_open boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_account public.profiles;
begin
  perform private.require_superadmin();
  if p_id = (select auth.uid()) then
    raise exception 'akun_sendiri' using errcode = '22023';
  end if;
  select * into v_account from public.profiles where user_id = p_id and (status = 'nonaktif') = p_open for update;
  if not found then
    raise exception 'data_berubah' using errcode = '22023';
  end if;
  update public.profiles set
    status = case when not p_open then 'nonaktif' when approved_at is null then 'menunggu' else 'aktif' end::public.account_status,
    -- Yang aksesnya dibuka lagi selalu mulai sebagai pembina.
    role = 'pembina'
  where user_id = p_id;
  perform private.log(case when p_open then 'akun_dibuka' else 'akun_ditutup' end, p_id::text, jsonb_build_object('nama', v_account.full_name));
end $$;

-- JD-10: hanya jadwal milik akun yang sedang masuk, dan hanya bulan yang sudah terbit (JD-11).
create function public.my_roster() returns jsonb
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
  return jsonb_build_object(
    'linked', v_helper is not null,
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'title', i.title, 'dress_code', i.dress_code, 'note', i.note,
        'leave', exists (select 1 from public.helper_leaves l where l.helper_id = v_helper and l.day = d.day),
        'tasks', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'service_id', b.id, 'service', b.name, 'time', to_char(b.start_time, 'HH24:MI'), 'section', r.section, 'name', r.name, 'note', r.note
          ) order by b.start_time, b.position, r.position), '[]'::jsonb)
          from public.roster_entries e
          join public.roster_rows r on r.id = e.row_id
          join public.roster_blocks b on b.id = r.block_id
          where e.helper_id = v_helper and e.day = d.day and private.is_published(e.day)
        )
      ) order by d.day), '[]'::jsonb)
      from (
        select day from public.roster_entries where helper_id = v_helper and day >= private.today() and private.is_published(day)
        union select day from public.helper_leaves where helper_id = v_helper and day >= private.today()
      ) d left join public.roster_days i on i.day = d.day
    )
  );
end $$;
