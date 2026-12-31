-- PB-8: status pelayanan, KOM, baptisan, dan COOL kakak pembina. Hanya dipakai di MDL.
alter table public.helpers add column standing text check (standing in ('pembina', 'asisten', 'aktivis'));
grant insert (standing), update (standing) on public.helpers to authenticated;

-- Terpisah dari helpers, karena hanya Super Admin yang boleh melihatnya. Kolom kosong berarti belum diketahui, 'Belum' berarti belum ikut.
create table public.helper_faith (
  helper_id uuid primary key references public.helpers (id) on delete cascade,
  kom text check (btrim(kom) <> ''),
  baptized boolean,
  cool text check (btrim(cool) <> ''),
  updated_at timestamptz not null default now()
);
alter table public.helper_faith enable row level security;
grant select on public.helper_faith to authenticated;
create policy helper_faith_read on public.helper_faith for select to authenticated using ((select private.is_superadmin()));

create function public.set_helper_faith(p_helper_id uuid, p_kom text, p_baptized boolean, p_cool text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  insert into public.helper_faith (helper_id, kom, baptized, cool, updated_at)
  values (p_helper_id, nullif(btrim(p_kom), ''), p_baptized, nullif(btrim(regexp_replace(p_cool, '\s+', ' ', 'g')), ''), private.clock())
  on conflict (helper_id) do update set kom = excluded.kom, baptized = excluded.baptized, cool = excluded.cool, updated_at = excluded.updated_at;
end $$;
grant execute on function public.set_helper_faith(uuid, text, boolean, text) to authenticated;

-- Ditambah: standing dan faith. faith kosong untuk selain Super Admin, karena fungsinya memakai izin pemanggilnya.
create or replace function public.helper_detail(p_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'helper', jsonb_build_object('id', h.id, 'name', h.name, 'mobile', h.mobile, 'birth_date', h.birth_date,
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
