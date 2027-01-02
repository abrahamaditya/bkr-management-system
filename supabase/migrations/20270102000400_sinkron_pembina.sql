-- PB-6: saat menyetujui atau menghubungkan akun (pembina maupun Super Admin) ke data pembina,
-- Super Admin dapat memilih kolom mana saja yang ikut diperbarui dari isian akun.

drop function if exists public.approve_account(uuid, public.app_role, uuid, text);
create function public.approve_account(
  p_id uuid,
  p_role public.app_role,
  p_helper_id uuid,
  p_helper_name text,
  p_apply_fields text[] default null
) returns void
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
    insert into public.helpers (name, nickname, birth_date) values (p_helper_name, v_account.nickname, v_account.birth_date) returning id into v_helper;
  elsif p_apply_fields is null then
    update public.helpers set birth_date = coalesce(birth_date, v_account.birth_date), nickname = coalesce(nickname, v_account.nickname) where id = v_helper;
    if not found then
      raise exception 'sudah_tidak_ada' using errcode = '22023';
    end if;
  else
    update public.helpers
    set
      name = case when 'name' = any (p_apply_fields) then v_account.full_name else name end,
      nickname = case when 'nickname' = any (p_apply_fields) then v_account.nickname else nickname end,
      birth_date = case when 'birth_date' = any (p_apply_fields) then v_account.birth_date else birth_date end
    where id = v_helper;
    if not found then
      raise exception 'sudah_tidak_ada' using errcode = '22023';
    end if;
  end if;
  update public.profiles set status = 'aktif', role = p_role, helper_id = v_helper, approved_at = private.clock() where user_id = p_id;
  perform private.log('akun_disetujui', p_id::text, jsonb_build_object('nama', v_account.full_name, 'peran', p_role));
end $$;
revoke all on function public.approve_account(uuid, public.app_role, uuid, text, text[]) from public, anon;
grant execute on function public.approve_account(uuid, public.app_role, uuid, text, text[]) to authenticated;

drop function if exists public.change_account(uuid, public.app_role, uuid, text);
create function public.change_account(
  p_id uuid,
  p_role public.app_role,
  p_helper_id uuid,
  p_helper_name text default null,
  p_apply_fields text[] default null
) returns void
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
  elsif v_helper is not null then
    if p_apply_fields is null then
      if v_helper is distinct from v_account.helper_id then
        update public.helpers
        set birth_date = coalesce(birth_date, v_account.birth_date), nickname = coalesce(nickname, v_account.nickname)
        where id = v_helper;
        if not found then
          raise exception 'sudah_tidak_ada' using errcode = '22023';
        end if;
      end if;
    else
      update public.helpers
      set
        name = case when 'name' = any (p_apply_fields) then v_account.full_name else name end,
        nickname = case when 'nickname' = any (p_apply_fields) then v_account.nickname else nickname end,
        birth_date = case when 'birth_date' = any (p_apply_fields) then v_account.birth_date else birth_date end
      where id = v_helper;
      if not found then
        raise exception 'sudah_tidak_ada' using errcode = '22023';
      end if;
    end if;
  end if;
  update public.profiles set role = p_role, helper_id = v_helper where user_id = p_id;
  if p_role <> v_account.role then
    perform private.log('peran_diubah', p_id::text, jsonb_build_object('nama', v_account.full_name, 'dari', v_account.role, 'menjadi', p_role));
  end if;
end $$;
revoke all on function public.change_account(uuid, public.app_role, uuid, text, text[]) from public, anon;
grant execute on function public.change_account(uuid, public.app_role, uuid, text, text[]) to authenticated;
