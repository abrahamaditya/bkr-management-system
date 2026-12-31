-- AN-1: orang tua dicatat sebagai Papi, Mami, dan Lainnya, misalnya wali atau oma.
-- Nama lama tidak diketahui papi atau mami, jadi pindah ke Lainnya sampai diisi ulang. Izin kolomnya ikut pindah.
alter table public.kids rename column parent_name to guardian_name;
alter table public.kids add column father_name text, add column mother_name text;
-- Gabungan ketiganya. Daftar, laporan, dan syarat kartu (KR-5) tetap membaca kolom ini, dan tidak ada yang bisa mengisinya langsung.
alter table public.kids add column parent_name text generated always as (
  nullif(substr(coalesce(' / ' || father_name, '') || coalesce(' / ' || mother_name, '') || coalesce(' / ' || guardian_name, ''), 4), '')
) stored;
grant insert (father_name, mother_name), update (father_name, mother_name) on public.kids to authenticated;

create or replace function private.kids_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.address := nullif(btrim(new.address), '');
  new.mobile := nullif(btrim(new.mobile), '');
  new.father_name := nullif(btrim(new.father_name), '');
  new.mother_name := nullif(btrim(new.mother_name), '');
  new.guardian_name := nullif(btrim(new.guardian_name), '');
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

-- parent_name mengikuti tiga kolomnya, jadi tidak ikut dicatat sebagai perubahan.
create or replace function private.kids_after_change() returns trigger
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
  where n.value is distinct from to_jsonb(old) -> n.key and n.key not in ('updated_at', 'parent_name');
  if v_columns is not null then
    perform private.log('anak_diubah', new.id, jsonb_build_object('kolom', v_columns));
  end if;
  return null;
end $$;

-- Aplikasi lama mengisi yang kosong dengan "-", jadi "- / -" juga dianggap kosong.
create or replace function private.missing(k public.kids) returns text[]
language sql immutable
as $$
  select array_remove(array[
    case when k.birth_date is null then 'birth_date' end,
    case when btrim(coalesce(k.parent_name, ''), ' -/') = '' then 'parent_name' end,
    case when btrim(coalesce(k.mobile, '')) in ('', '-') then 'mobile' end,
    case when btrim(coalesce(k.school, '')) in ('', '-') then 'school' end,
    case when btrim(coalesce(k.address, '')) in ('', '-') then 'address' end
  ], null)
$$;

-- Gabung data dobel: Papi, Mami, dan Lainnya yang masih kosong diisi satu per satu. Nama yang sudah ada di salah satunya tidak ditulis dua kali.
create or replace function private.merge_plan(p_keep text, p_remove text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_keep public.kids;
  v_remove public.kids;
  v_total integer;
  v_duplicate integer;
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  if p_keep = p_remove then
    raise exception 'anak_yang_sama' using errcode = '22023';
  end if;
  select * into v_keep from public.kids where id = p_keep;
  select * into v_remove from public.kids where id = p_remove;
  if v_keep.id is null or v_remove.id is null then
    raise exception 'anak_tidak_ditemukan' using errcode = '22023';
  end if;
  select count(*), count(*) filter (where exists (
    select 1 from public.attendance k where k.kid_id = p_keep and k.service_id = r.service_id
  )) into v_total, v_duplicate from public.attendance r where r.kid_id = p_remove;
  return jsonb_build_object(
    'moved', v_total - v_duplicate,
    'duplicate', v_duplicate,
    'before', (select count(*) from public.attendance where kid_id = p_keep),
    'filled', (
      select coalesce(jsonb_agg(c.name order by c.position), '[]'::jsonb)
      from unnest(array['birth_date', 'father_name', 'mother_name', 'guardian_name', 'mobile', 'school', 'address', 'group_name']) with ordinality c(name, position)
      where to_jsonb(v_keep) ->> c.name is null and to_jsonb(v_remove) ->> c.name is not null
        and (c.name not in ('father_name', 'mother_name', 'guardian_name')
          or lower(to_jsonb(v_remove) ->> c.name) not in (lower(coalesce(v_keep.father_name, '')), lower(coalesce(v_keep.mother_name, '')), lower(coalesce(v_keep.guardian_name, ''))))
    ) || case
      when exists (select 1 from public.shepherds where kid_id = p_remove) and not exists (select 1 from public.shepherds where kid_id = p_keep)
      then '["shepherd"]'::jsonb else '[]'::jsonb end,
    'has_points', exists (select 1 from public.kid_points where kid_id = p_remove and total > 0)
  );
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
