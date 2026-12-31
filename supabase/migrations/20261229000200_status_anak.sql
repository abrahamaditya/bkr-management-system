-- AN-18: anak tetap atau anak yang hanya sekali datang. Anak yang sudah terdaftar dianggap anak tetap sampai diubah.
alter table public.kids add column one_time boolean not null default false;
grant insert (one_time), update (one_time) on public.kids to authenticated;

-- Daftar anak ikut membawa statusnya. Selebihnya sama dengan sebelumnya.
create or replace function public.kid_list(p_scope text) returns json
language sql stable set search_path = ''
as $$
  select coalesce(json_agg(json_build_object(
    'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'group_name', k.group_name, 'one_time', k.one_time,
    'card_printed', k.card_printed, 'card_delivered', k.card_delivered, 'completeness', private.completeness(k),
    'missing', to_jsonb(private.missing(k)), 'registered', (k.created_at at time zone 'Asia/Jakarta')::date,
    'attended', coalesce(a.total, 0), 'last', a.last, 'present', d.present, 'possible', d.possible,
    'points', coalesce(p.total, 0), 'gemar', p.gemar
  ) order by lower(k.name), k.id), '[]'::json)
  from public.kids k
  join private.kid_days(p_scope) d on d.kid_id = k.id
  left join (
    select att.kid_id, count(*) filter (where s.scope = p_scope)::int as total, max(s.service_date) as last
    from public.attendance att join public.services s on s.id = att.service_id
    group by att.kid_id
  ) a on a.kid_id = k.id
  left join public.kid_points p on p.kid_id = k.id and p.period = p_scope
$$;
