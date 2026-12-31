-- PB-1: nama panggilan kakak pembina. Kosong berarti belum diisi. "Kak" selalu ditulis aplikasi, jadi yang ikut diketik dibuang.
alter table public.helpers add column nickname text check (length(nickname) between 1 and 30);
grant insert (nickname), update (nickname) on public.helpers to authenticated;
-- Dipakai trigger helpers_before_write, yang berjalan dengan izin pemanggilnya.
grant execute on function private.clean_nickname(text) to authenticated;

create or replace function private.helpers_before_write() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.nickname := nullif(private.clean_nickname(new.nickname), '');
  new.duties := private.clean_list(new.duties);
  new.teams := private.clean_list(new.teams);
  new.updated_at := private.clock();
  if new.birth_date > private.today() then
    raise exception 'tanggal_lahir_di_masa_depan' using errcode = '22023';
  end if;
  return new;
end $$;

-- PB-6: nama panggilan dari pendaftaran juga mengisi data pembina yang masih kosong.
create or replace function public.approve_account(p_id uuid, p_role public.app_role, p_helper_id uuid, p_helper_name text) returns void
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
  else
    update public.helpers set birth_date = coalesce(birth_date, v_account.birth_date), nickname = coalesce(nickname, v_account.nickname) where id = v_helper;
    if not found then
      raise exception 'sudah_tidak_ada' using errcode = '22023';
    end if;
  end if;
  update public.profiles set status = 'aktif', role = p_role, helper_id = v_helper, approved_at = private.clock() where user_id = p_id;
  perform private.log('akun_disetujui', p_id::text, jsonb_build_object('nama', v_account.full_name, 'peran', p_role));
end $$;

-- Ditambah nickname di ketiga fungsi ini. Selebihnya sama.
create or replace function public.helper_detail(p_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'helper', jsonb_build_object('id', h.id, 'name', h.name, 'nickname', h.nickname, 'mobile', h.mobile, 'birth_date', h.birth_date,
      'duties', to_jsonb(h.duties), 'teams', to_jsonb(h.teams), 'active', h.active, 'standing', h.standing),
    'faith', (select jsonb_build_object('kom', f.kom, 'baptized', f.baptized, 'cool', f.cool) from public.helper_faith f where f.helper_id = h.id),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', e.day, 'service', b.name, 'time', to_char(t.at, 'HH24:MI'), 'task', r.name, 'note', r.note) order by e.day, t.at, r.position), '[]'::jsonb)
      from public.roster_entries e
      join public.roster_rows r on r.id = e.row_id
      join public.roster_blocks b on b.id = r.block_id
      cross join lateral (select private.block_time(b, e.day) as at) t
      where e.helper_id = h.id and e.day >= private.today() and t.at is not null),
    'leaves', (select coalesce(jsonb_agg(l.day order by l.day), '[]'::jsonb)
      from public.helper_leaves l where l.helper_id = h.id and l.day >= private.today())
  )
  from public.helpers h where h.id = p_id
$$;

create or replace function public.roster_month(p_month text) returns jsonb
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
    'made', exists (select 1 from public.roster_months, bounds where month = first),
    'published_at', (select published_at from public.roster_publications, bounds where month = first),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'special', private.is_special_day(d.day), 'title', i.title, 'dress_code', i.dress_code,
        'leaves', (select coalesce(jsonb_agg(l.helper_id), '[]'::jsonb) from public.helper_leaves l where l.day = d.day)
      ) order by d.day), '[]'::jsonb)
      from days d left join public.roster_days i on i.day = d.day),
    'blocks', (select coalesce(jsonb_agg(private.block_json(b, first, last) order by b.special_date nulls first, b.start_time, b.position), '[]'::jsonb)
      from public.roster_blocks b, bounds
      where b.special_date between first and last
        or (b.special_date is null and (not b.removed
          or exists (select 1 from entries e join public.roster_rows r on r.id = e.row_id where r.block_id = b.id)))),
    'times', (select coalesce(jsonb_agg(jsonb_build_object('block_id', block_id, 'day', day, 'time', to_char(start_time, 'HH24:MI')) order by day, block_id), '[]'::jsonb)
      from public.roster_times, bounds where day between first and last),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
      'row_id', row_id, 'day', day, 'helper_id', helper_id, 'other_name', other_name) order by id), '[]'::jsonb) from entries),
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'nickname', nickname, 'active', active, 'duties', to_jsonb(duties), 'teams', to_jsonb(teams)) order by lower(name)), '[]'::jsonb)
      from public.helpers)
  )
$$;

create or replace function public.service_report(p_service_id uuid) returns jsonb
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
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'nickname', nickname, 'duties', to_jsonb(duties)) order by lower(name)), '[]'::jsonb) from public.helpers where active) end,
    'signature', (select strokes from private.signatures where user_id = (select auth.uid()))
  );
end $$;
