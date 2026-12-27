-- Penggembalaan, hanya di MDL. Superadmin membagi anak ke kakak pembina, dan setiap kakak melihat anaknya sendiri.

-- GB-1: satu anak satu gembala. Yang tidak ada di sini belum punya gembala.
create table public.shepherds (
  kid_id text primary key references public.kids (id) on delete cascade,
  -- GB-6: pembina yang masih menggembalakan tidak bisa dihapus.
  helper_id uuid not null constraint shepherds_helper references public.helpers (id) on delete restrict
);
create index shepherds_by_helper on public.shepherds (helper_id);

create function private.require_flock_branch() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if private.branch() <> 'mdl' then
    raise exception 'penggembalaan_tidak_tersedia' using errcode = '22023';
  end if;
end $$;

create function private.require_flock_manager() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  perform private.require_flock_branch();
end $$;

-- GB-8. Nama kakaknya ikut dicatat, supaya riwayatnya tetap terbaca setelah data kakaknya dihapus.
create function private.log_shepherd(p_kid_id text, p_kid_name text, p_from uuid, p_to uuid, p_cause text) returns void
language sql security definer set search_path = ''
as $$
  select private.log(case when p_to is null then 'gembala_dilepas' else 'gembala_diubah' end, p_kid_id, jsonb_build_object(
    'nama', p_kid_name, 'sebab', p_cause,
    'dari', (select name from public.helpers where id = p_from), 'dari_id', p_from,
    'menjadi', (select name from public.helpers where id = p_to), 'menjadi_id', p_to
  ))
$$;
create index audit_log_shepherd on public.audit_log (at desc, id desc) where action in ('gembala_diubah', 'gembala_dilepas');

create function private.kids_release_shepherd() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.log_shepherd(old.id, old.name, f.helper_id, null, 'anak_dihapus') from public.shepherds f where f.kid_id = old.id;
  return old;
end $$;
create trigger kids_release_shepherd before delete on public.kids for each row execute function private.kids_release_shepherd();

-- GB-4 dan GB-5. Semua tahun dihitung, dan hitungan harinya sama dengan laporan (LP-2 sampai LP-4).
create function private.flock_numbers()
returns table (helper_id uuid, kids integer, aged integer, average_age numeric, average_time text, present integer, possible integer, services jsonb)
language sql stable set search_path = ''
as $$
  with visits as (
    select f.helper_id, s.name, s.start_time
    from private.reported_services(null) s
    join public.attendance a on a.service_id = s.id
    join public.shepherds f on f.kid_id = a.kid_id
  ), services as materialized (
    -- Tanpa materialized, semua absen dibaca ulang untuk setiap kakak.
    -- Jam ibadah bisa berganti, jadi yang dipakai jam yang paling sering dihadiri.
    select helper_id, name, count(*)::int as attendance, to_char(mode() within group (order by start_time), 'HH24:MI') as time
    from visits group by helper_id, name
  ), times as materialized (
    -- Dibulatkan ke menit terdekat.
    select helper_id, to_char(avg(start_time::interval) + interval '30 seconds', 'HH24:MI') as average from visits group by helper_id
  )
  select f.helper_id, count(*)::int, count(k.birth_date)::int,
    round(avg(extract(year from age(private.today(), k.birth_date))), 1),
    (select t.average from times t where t.helper_id = f.helper_id),
    sum(d.present)::int, sum(d.possible)::int,
    (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'time', s.time, 'attendance', s.attendance)
        order by s.attendance desc, s.time, s.name), '[]'::jsonb)
      from services s where s.helper_id = f.helper_id)
  from public.shepherds f
  join public.kids k on k.id = f.kid_id
  join private.kid_days(null) d on d.kid_id = f.kid_id
  group by f.helper_id
$$;

create function private.flock_kids(p_helper_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  with visits as (
    select a.kid_id, s.name, count(*) as attendance, mode() within group (order by s.start_time) as time
    from private.reported_services(null) s
    join public.attendance a on a.service_id = s.id
    join public.shepherds f on f.kid_id = a.kid_id and f.helper_id = p_helper_id
    group by a.kid_id, s.name
  ), usual as (
    select distinct on (kid_id) kid_id, name, time from visits order by kid_id, attendance desc, time, name
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'parent_name', k.parent_name, 'mobile', k.mobile,
    'present', d.present, 'possible', d.possible,
    'last', (select max(s.service_date) from public.attendance a join public.services s on s.id = a.service_id where a.kid_id = k.id),
    'usual', case when u.kid_id is not null then jsonb_build_object('name', u.name, 'time', to_char(u.time, 'HH24:MI')) end
  ) order by lower(k.name), k.id), '[]'::jsonb)
  from public.shepherds f
  join public.kids k on k.id = f.kid_id
  join private.kid_days(null) d on d.kid_id = f.kid_id
  left join usual u on u.kid_id = f.kid_id
  where f.helper_id = p_helper_id
$$;

create function private.reported_through() returns date
language sql stable set search_path = ''
as $$ select max(service_date) from private.reported_services(null) $$;

-- GB-3: setiap akun hanya menerima anak yang ia gembalakan sendiri.
create function public.my_flock() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_helper uuid;
begin
  perform private.require_staff();
  perform private.require_flock_branch();
  select helper_id into v_helper from public.profiles where user_id = (select auth.uid());
  return jsonb_build_object(
    'linked', v_helper is not null,
    'through', private.reported_through(),
    'kids', private.flock_kids(v_helper)
  );
end $$;

create function public.flock_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_flock_manager();
  return jsonb_build_object(
    'through', private.reported_through(),
    'helpers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', h.id, 'name', h.name, 'active', h.active, 'kids', coalesce(n.kids, 0), 'aged', coalesce(n.aged, 0),
        'average_age', n.average_age, 'average_time', n.average_time, 'present', coalesce(n.present, 0), 'possible', coalesce(n.possible, 0),
        'services', coalesce(n.services, '[]'::jsonb)
      ) order by n.kids is null, lower(h.name)), '[]'::jsonb)
      from public.helpers h left join private.flock_numbers() n on n.helper_id = h.id
    ),
    'unassigned', (
      select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'birth_date', k.birth_date) order by lower(k.name), k.id), '[]'::jsonb)
      from public.kids k where not exists (select 1 from public.shepherds f where f.kid_id = k.id)
    )
  );
end $$;

create function public.helper_flock(p_helper_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_flock_manager();
  return (
    select jsonb_build_object(
      'through', private.reported_through(),
      'helper', jsonb_build_object(
        'id', h.id, 'name', h.name, 'active', h.active, 'kids', coalesce(n.kids, 0), 'aged', coalesce(n.aged, 0),
        'average_age', n.average_age, 'average_time', n.average_time, 'present', coalesce(n.present, 0), 'possible', coalesce(n.possible, 0),
        'services', coalesce(n.services, '[]'::jsonb)),
      'kids', private.flock_kids(h.id))
    from public.helpers h left join private.flock_numbers() n on n.helper_id = h.id
    where h.id = p_helper_id
  );
end $$;

-- Untuk layar pembagian dan profil anak.
create function public.shepherd_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_flock_manager();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('kid_id', f.kid_id, 'helper_id', h.id, 'helper_name', h.name) order by f.kid_id), '[]'::jsonb)
    from public.shepherds f join public.helpers h on h.id = f.helper_id
  );
end $$;

-- GB-1, GB-2, dan GB-6. Kakak yang tidak aktif juga bisa diberi anak. Anak di p_add yang sudah punya gembala lain langsung pindah.
-- p_remove hanya melepas anak yang memang digembalakan p_helper_id.
create function public.change_flock(p_helper_id uuid, p_add text[], p_remove text[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_kid record;
begin
  perform private.require_flock_manager();
  perform 1 from public.helpers where id = p_helper_id for share;
  if not found then
    raise exception 'sudah_tidak_ada' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_add) a(id) where not exists (select 1 from public.kids k where k.id = a.id)) then
    raise exception 'anak_tidak_ditemukan' using errcode = '22023';
  end if;

  for v_kid in
    delete from public.shepherds f using public.kids k
    where k.id = f.kid_id and f.helper_id = p_helper_id and f.kid_id = any (p_remove) and f.kid_id <> all (p_add)
    returning k.id, k.name
  loop
    perform private.log_shepherd(v_kid.id, v_kid.name, p_helper_id, null, 'manual');
  end loop;

  for v_kid in
    select k.id, k.name, f.helper_id as before
    from public.kids k left join public.shepherds f on f.kid_id = k.id
    where k.id = any (p_add) and f.helper_id is distinct from p_helper_id
    order by k.id
  loop
    insert into public.shepherds (kid_id, helper_id) values (v_kid.id, p_helper_id)
      on conflict (kid_id) do update set helper_id = excluded.helper_id;
    perform private.log_shepherd(v_kid.id, v_kid.name, v_kid.before, p_helper_id, 'manual');
  end loop;
end $$;

-- GB-8. Tanpa p_kid_id, riwayat semua anak. Nama yang dipakai nama sekarang, kalau datanya masih ada.
create function public.shepherd_history(p_kid_id text default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_flock_manager();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'at', l.at, 'by', private.staff_name(l.actor), 'actor_role', l.actor_role, 'kid_id', k.id, 'name', coalesce(k.name, l.detail ->> 'nama'),
      'from', coalesce(f.name, l.detail ->> 'dari'), 'to', coalesce(t.name, l.detail ->> 'menjadi'), 'cause', l.detail ->> 'sebab'
    ) order by l.at desc, l.id desc), '[]'::jsonb)
    from public.audit_log l
    left join public.kids k on k.id = l.subject
    left join public.helpers f on f.id = (l.detail ->> 'dari_id')::uuid
    left join public.helpers t on t.id = (l.detail ->> 'menjadi_id')::uuid
    where l.action in ('gembala_diubah', 'gembala_dilepas') and (p_kid_id is null or l.subject = p_kid_id)
  );
end $$;
