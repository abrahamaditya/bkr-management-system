-- PB-7 dan LI-9: status satu kakak di setiap ibadah, diatur dari data pembinanya. Ibadah yang tidak disebut tidak berubah.
-- p_posts: nama ibadah ke jabatannya, atau null untuk mencabutnya.
create function public.set_helper_posts(p_helper_id uuid, p_posts jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_service text;
  v_post text;
  v_team text;
begin
  perform private.require_reports();
  perform private.only_superadmin();
  for v_service, v_post in select btrim(key), value from jsonb_each_text(p_posts) loop
    delete from public.report_posts where helper_id = p_helper_id and lower(btrim(service_name)) = lower(v_service);
    if v_post is not null then
      insert into public.report_posts (service_name, post, helper_id) values (v_service, v_post, p_helper_id);
      -- Sama dengan set_report_posts: yang ditunjuk ikut menjadi anggota pasukan ibadah itu.
      select team into v_team from public.roster_blocks
      where lower(btrim(name)) = lower(v_service) and special_date is null and not removed and team is not null order by position limit 1;
      if v_team is not null then
        update public.helpers set teams = teams || v_team where id = p_helper_id and not (v_team = any (teams));
      end if;
    end if;
    perform private.log('petugas_laporan_diubah', v_service, jsonb_build_object('nama',
      (select coalesce(jsonb_agg(jsonb_build_object('jabatan', r.post, 'nama', h.name)), '[]'::jsonb)
        from public.report_posts r join public.helpers h on h.id = r.helper_id where lower(btrim(r.service_name)) = lower(v_service))));
  end loop;
end $$;

grant execute on function public.set_helper_posts(uuid, jsonb) to authenticated;
