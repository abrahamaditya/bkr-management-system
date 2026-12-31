-- Profil anak ikut memuat jam absennya, supaya setiap bintang bisa menjelaskan ibadah, jam, dan cara absennya.
-- days: setiap tanggal ibadah sejak anak didaftarkan, beserta kegiatan yang ia hadiri.
create or replace function public.kid_detail(p_kid_id text, p_scope text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'kid', to_jsonb(k) - 'request_id' || jsonb_build_object('completeness', private.completeness(k)),
    'points', (select to_jsonb(p) - 'kid_id' - 'period' from public.kid_points p where p.kid_id = k.id and p.period = p_scope),
    'attended', (
      select count(*) from public.attendance a join public.services s on s.id = a.service_id
      where a.kid_id = k.id and s.scope = p_scope
    ),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('date', d.service_date, 'attended', d.attended) order by d.service_date), '[]'::jsonb)
      from (
        select s.service_date, coalesce(jsonb_agg(jsonb_build_object(
          'service_id', s.id, 'name', s.name, 'time', to_char(s.start_time, 'HH24:MI'), 'attended_at', a.attended_at, 'method', a.method
        ) order by s.start_time) filter (where a.id is not null), '[]'::jsonb) as attended
        from public.services s
        left join public.attendance a on a.service_id = s.id and a.kid_id = k.id
        where s.scope = p_scope and s.service_date <= private.today()
        group by s.service_date
      ) d
      where d.attended <> '[]'::jsonb or d.service_date >= (k.created_at at time zone 'Asia/Jakarta')::date
    )
  )
  from public.kids k where k.id = p_kid_id
$$;
