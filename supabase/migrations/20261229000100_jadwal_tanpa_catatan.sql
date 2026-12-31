-- JD-7: catatan per tanggal tidak dipakai lagi. Tanggal hanya punya dress code dan daftar izin.
-- Keterangan tugas (roster_rows.note) tetap ada.
drop function public.save_roster_day(date, text, text, text, uuid[]);

create function public.save_roster_day(p_day date, p_title text, p_dress_code text, p_leaves uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  insert into public.roster_days (day, title, dress_code)
  values (p_day, nullif(btrim(p_title), ''), nullif(btrim(p_dress_code), ''))
  on conflict (day) do update set title = excluded.title, dress_code = excluded.dress_code;
  delete from public.helper_leaves where day = p_day;
  insert into public.helper_leaves (helper_id, day) select distinct id, p_day from unnest(p_leaves) as id;
end $$;

revoke all on function public.save_roster_day(date, text, text, uuid[]) from public, anon;
grant execute on function public.save_roster_day(date, text, text, uuid[]) to authenticated;

-- Satu bulan jadwal. Nomor HP dan tanggal lahir pembina sengaja tidak ikut, karena hasilnya disimpan di HP.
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
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
      'row_id', row_id, 'day', day, 'helper_id', helper_id, 'other_name', other_name) order by id), '[]'::jsonb) from entries),
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'active', active, 'duties', to_jsonb(duties), 'teams', to_jsonb(teams)) order by lower(name)), '[]'::jsonb)
      from public.helpers)
  )
$$;

-- JD-10: hanya jadwal milik akun yang sedang masuk, dan hanya bulan yang sudah terbit (JD-11).
create or replace function public.my_roster() returns jsonb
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
        'day', d.day, 'title', i.title, 'dress_code', i.dress_code,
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

alter table public.roster_days drop column note;
