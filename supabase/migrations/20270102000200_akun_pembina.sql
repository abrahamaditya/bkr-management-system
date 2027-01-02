-- PB-6 dan AK-12: Super Admin pertama dan akun yang sudah aktif juga bisa dicocokkan atau dibuatkan data pembinanya.

create or replace function public.register_account(p_full_name text, p_nickname text, p_birth_date date, p_address text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_first boolean;
  v_clean_name text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_clean_nick text := private.clean_nickname(p_nickname);
  v_helper uuid;
begin
  if not exists (select 1 from auth.users where id = v_user and raw_app_meta_data -> 'providers' = '["google"]'::jsonb) then
    raise exception 'bukan_akun_google' using errcode = '42501';
  end if;
  if v_clean_name = '' or coalesce(v_clean_nick, '') = ''
    or p_birth_date is null or btrim(coalesce(p_address, '')) = '' then
    raise exception 'data_diri_belum_lengkap' using errcode = '22023';
  end if;
  if p_birth_date > private.today() then
    raise exception 'tanggal_lahir_di_masa_depan' using errcode = '22023';
  end if;

  v_first := exists (
      select 1 from auth.users u join private.first_superadmin f on f.email = lower(u.email) where u.id = v_user
    ) and not exists (select 1 from public.profiles where role = 'superadmin' and status = 'aktif');

  if v_first then
    select case when count(*) = 1 then (array_agg(h.id))[1] end into v_helper
    from public.helpers h
    where not exists (select 1 from public.profiles p where p.helper_id = h.id)
      and (
        lower(btrim(h.name)) = lower(v_clean_name)
        or (
          h.birth_date = p_birth_date
          and (
            lower(split_part(h.name, ' ', 1)) = lower(v_clean_nick)
            or lower(coalesce(h.nickname, '')) = lower(v_clean_nick)
            or lower(v_clean_name) like lower(split_part(h.name, ' ', 1)) || ' %'
          )
        )
      );
    if v_helper is not null then
      update public.helpers set birth_date = coalesce(birth_date, p_birth_date), nickname = coalesce(nickname, v_clean_nick) where id = v_helper;
    end if;
  end if;

  insert into public.profiles (user_id, role, status, full_name, nickname, birth_date, address, helper_id, requested_at, approved_at)
  values (
    v_user, case when v_first then 'superadmin' else 'pembina' end::public.app_role,
    case when v_first then 'aktif' else 'menunggu' end::public.account_status,
    v_clean_name, v_clean_nick, p_birth_date, btrim(p_address), v_helper,
    private.clock(), case when v_first then private.clock() end)
  on conflict (user_id) do update set
    full_name = excluded.full_name, nickname = excluded.nickname, birth_date = excluded.birth_date, address = excluded.address
    where profiles.status = 'menunggu';
  if not found then
    raise exception 'akun_sudah_terdaftar' using errcode = '22023';
  end if;
end $$;

drop function public.change_account(uuid, public.app_role, uuid);
create function public.change_account(p_id uuid, p_role public.app_role, p_helper_id uuid, p_helper_name text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_account public.profiles;
  v_helper uuid := p_helper_id;
begin
  perform private.require_superadmin();
  select * into v_account from public.profiles where user_id = p_id and status = 'aktif' for update;
  if not found then
    raise exception 'data_berubah' using errcode = '22023';
  end if;
  if p_role <> v_account.role and p_id = (select auth.uid()) then
    raise exception 'akun_sendiri' using errcode = '22023';
  end if;
  if v_helper is null and nullif(btrim(coalesce(p_helper_name, '')), '') is not null then
    insert into public.helpers (name, nickname, birth_date)
    values (btrim(p_helper_name), v_account.nickname, v_account.birth_date)
    returning id into v_helper;
  elsif v_helper is not null and v_helper is distinct from v_account.helper_id then
    update public.helpers
    set birth_date = coalesce(birth_date, v_account.birth_date), nickname = coalesce(nickname, v_account.nickname)
    where id = v_helper;
    if not found then
      raise exception 'sudah_tidak_ada' using errcode = '22023';
    end if;
  end if;
  update public.profiles set role = p_role, helper_id = v_helper where user_id = p_id;
  if p_role <> v_account.role then
    perform private.log('peran_diubah', p_id::text, jsonb_build_object('nama', v_account.full_name, 'dari', v_account.role, 'menjadi', p_role));
  end if;
end $$;
revoke all on function public.change_account(uuid, public.app_role, uuid, text) from public, anon;
grant execute on function public.change_account(uuid, public.app_role, uuid, text) to authenticated;
