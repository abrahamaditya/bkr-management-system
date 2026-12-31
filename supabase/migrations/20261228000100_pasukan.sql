-- PB-7: pasukan melayani satu ibadah. Koordinator dan wakilnya sama dengan pengurus ibadah itu (LI-9), jadi tidak dicatat dua kali.

-- Ditambah teams: pasukan setiap ibadah di format mingguan.
create or replace function public.report_post_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_reports();
  return jsonb_build_object(
    'services', (select coalesce(jsonb_agg(name order by start_time, position), '[]'::jsonb) from public.roster_blocks where special_date is null and not removed),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('name', team, 'service', name, 'time', to_char(start_time, 'HH24:MI')) order by start_time, position), '[]'::jsonb)
      from public.roster_blocks where special_date is null and not removed and team is not null),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('service', r.service_name, 'post', r.post, 'helper_id', h.id, 'name', h.name,
        'reached', exists (select 1 from public.profiles p where p.helper_id = h.id and p.status = 'aktif')) order by lower(h.name)), '[]'::jsonb)
      from public.report_posts r join public.helpers h on h.id = r.helper_id)
  );
end $$;

-- Yang ditunjuk otomatis menjadi anggota pasukan ibadah itu, supaya ikut ditawarkan paling atas waktu menyusun jadwal (JD-4).
create or replace function public.set_report_posts(p_service_name text, p_koordinator uuid[], p_wakil uuid[], p_penggerak uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_all uuid[] := p_koordinator || p_wakil || p_penggerak;
  v_team text;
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
  select team into v_team from public.roster_blocks
  where lower(btrim(name)) = lower(btrim(p_service_name)) and special_date is null and not removed and team is not null order by position limit 1;
  if v_team is not null then
    update public.helpers set teams = teams || v_team where id = any (v_all) and not (v_team = any (teams));
  end if;
  perform private.log('petugas_laporan_diubah', btrim(p_service_name), jsonb_build_object('nama',
    (select coalesce(jsonb_agg(jsonb_build_object('jabatan', r.post, 'nama', h.name)), '[]'::jsonb)
      from public.report_posts r join public.helpers h on h.id = r.helper_id where r.service_name = btrim(p_service_name))));
end $$;
