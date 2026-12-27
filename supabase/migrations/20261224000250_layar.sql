-- Data untuk layar. Hasilnya satu nilai JSON, jadi tidak terpotong batas 1.000 baris Supabase.
-- Fungsi baca berjalan sebagai pemanggilnya, jadi aturan akses di setiap tabel tetap berlaku.

-- Kolom data diri yang masih kosong. Aplikasi lama mengisi yang kosong dengan "-".
-- Tanpa "set search_path", supaya Postgres bisa melebur isinya ke query pemanggil. Daftar anak jadi sekitar 5 kali lebih cepat.
create function private.missing(k public.kids) returns text[]
language sql immutable
as $$
  select array_remove(array[
    case when k.birth_date is null then 'birth_date' end,
    case when btrim(coalesce(k.parent_name, '')) in ('', '-') then 'parent_name' end,
    case when btrim(coalesce(k.mobile, '')) in ('', '-') then 'mobile' end,
    case when btrim(coalesce(k.school, '')) in ('', '-') then 'school' end,
    case when btrim(coalesce(k.address, '')) in ('', '-') then 'address' end
  ], null)
$$;

-- AN-14
create function private.completeness(k public.kids) returns text
language sql immutable
as $$
  select case
    when private.missing(k) && '{birth_date,parent_name,mobile,address}' then 'kurang'
    when 'school' = any (private.missing(k)) then 'cukup'
    else 'lengkap'
  end
$$;

-- Waktu server dikirim supaya jam HP yang salah tidak mengubah status kegiatan (HI-4).
-- PR-7: tahun ini selalu ada di pilihan MDL, walaupun belum ada kegiatannya.
create function public.app_context() returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'now', private.clock(),
    'active_period', private.active_period(),
    'pending_accounts', private.pending_accounts(),
    'scopes', case
      when not private.is_staff() then null
      when private.active_period() is not null then (select jsonb_agg(name order by name desc) from public.periods)
      else (
        select jsonb_agg(scope order by scope desc)
        from (select scope from public.services union select extract(year from private.today())::int::text) s
      )
    end
  )
$$;

-- LP-2: satu tanggal baru dihitung setelah absen semua kegiatan di tanggal itu ditutup.
-- Tanpa p_scope, semua tahun ikut. Dipakai penggembalaan (GB-5).
-- p_names: hanya kegiatan dengan nama ini.
create function private.reported_services(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns setof public.services
language sql stable set search_path = ''
as $$
  select s.* from public.services s
  where (p_scope is null or s.scope = p_scope)
    and (p_from is null or s.service_date >= p_from)
    and (p_to is null or s.service_date <= p_to)
    and (p_names is null or s.name = any (p_names))
    and not exists (
      select 1 from public.services o
      where (p_scope is null or o.scope = p_scope) and o.service_date = s.service_date
        and private.clock() < (o.service_date + o.start_time) at time zone 'Asia/Jakarta' + interval '105 minutes'
    )
$$;

-- LP-3: hari ibadah dihitung per tanggal sejak anak didaftarkan, ditambah tanggal yang ia hadiri sebelum itu.
create function private.kid_days(p_scope text, p_from date default null, p_to date default null, p_names text[] default null)
returns table (kid_id text, present integer, possible integer)
language sql stable set search_path = ''
as $$
  with dates as (
    select array_agg(distinct service_date) as list from private.reported_services(p_scope, p_from, p_to, p_names)
  ), present as (
    select d.kid_id, count(*) as days, count(*) filter (where d.day < (k.created_at at time zone 'Asia/Jakarta')::date) as before
    from (
      select distinct a.kid_id, s.service_date as day
      from private.reported_services(p_scope, p_from, p_to, p_names) s join public.attendance a on a.service_id = s.id
    ) d join public.kids k on k.id = d.kid_id
    group by d.kid_id
  )
  select k.id, coalesce(p.days, 0)::int,
    -- width_bucket: berapa tanggal ibadah yang lebih awal dari tanggal daftarnya. dates.list sudah urut.
    (coalesce(cardinality(d.list) - width_bucket((k.created_at at time zone 'Asia/Jakarta')::date - 1, d.list), 0) + coalesce(p.before, 0))::int
  from public.kids k cross join dates d left join present p on p.kid_id = k.id
$$;

-- AN-13: anak yang tampil selalu sama, hanya angka kehadiran dan poinnya mengikuti p_scope.
-- Isi data diri tidak ikut, hanya nama kolom yang masih kosong, karena daftar ini disimpan di HP.
-- json dan bukan jsonb, karena daftarnya panjang dan json lebih cepat disusun.
create function public.kid_list(p_scope text) returns json
language sql stable set search_path = ''
as $$
  select coalesce(json_agg(json_build_object(
    'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'group_name', k.group_name,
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

-- days: setiap tanggal ibadah sejak anak didaftarkan, beserta kegiatan yang ia hadiri.
create function public.kid_detail(p_kid_id text, p_scope text) returns jsonb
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
          'service_id', s.id, 'name', s.name, 'time', to_char(s.start_time, 'HH24:MI'), 'method', a.method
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

-- Tanpa "set search_path" supaya bisa dilebur, sama seperti private.missing.
create function private.service_json(s public.services, p_locked boolean, p_present bigint) returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'date', s.service_date, 'time', to_char(s.start_time, 'HH24:MI'), 'scope', s.scope,
    'locked', p_locked, 'present', p_present
  )
$$;
create function private.service_json(s public.services) returns jsonb
language sql stable set search_path = ''
as $$
  select private.service_json(s, private.is_locked(s.period), (select count(*) from public.attendance a where a.service_id = s.id))
$$;

create function public.service_list(p_scope text) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(private.service_json(s, p.locked, coalesce(a.present, 0)) order by s.service_date desc, s.start_time desc, s.name), '[]'::jsonb)
  from public.services s
  -- Satu pilihan hanya berisi satu periode, jadi kuncinya cukup diperiksa sekali per periode.
  join (select o.period, private.is_locked(o.period) as locked from public.services o where o.scope = p_scope group by o.period) p on p.period is not distinct from s.period
  left join (
    select att.service_id, count(*) as present from public.attendance att join public.services o on o.id = att.service_id
    where o.scope = p_scope group by att.service_id
  ) a on a.service_id = s.id
  where s.scope = p_scope
$$;

-- HI-1 dan HI-3. Anak yang hadir di dua kegiatan dihitung sekali.
create function public.today_overview() returns jsonb
language sql stable set search_path = ''
as $$
  with todays as (
    select * from public.services s where s.service_date = private.today() and not private.is_locked(s.period)
  )
  select jsonb_build_object(
    'services', (
      select coalesce(jsonb_agg(private.service_json(s) order by s.start_time, s.name), '[]'::jsonb)
      from public.services s where s.id in (select id from todays)
    ),
    'unique_kids', (select count(distinct a.kid_id) from public.attendance a where a.service_id in (select id from todays))
  )
$$;

-- AB-10: yang terbaru di atas.
create function public.service_attendance(p_service_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'service', private.service_json(s),
    'present', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kid_id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'group_name', k.group_name,
        'attended_at', a.attended_at, 'method', a.method
      ) order by a.attended_at desc, k.name), '[]'::jsonb)
      from public.attendance a join public.kids k on k.id = a.kid_id where a.service_id = s.id
    )
  )
  from public.services s where s.id = p_service_id
$$;

-- AB-12
create function public.attended_elsewhere(p_service_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kid_id', a.kid_id, 'name', o.name, 'time', to_char(o.start_time, 'HH24:MI')
  ) order by o.start_time, o.name), '[]'::jsonb)
  from public.services s
  join public.services o on o.service_date = s.service_date and o.id <> s.id
  join public.attendance a on a.service_id = o.id
  where s.id = p_service_id
$$;

-- Daftar yang sering diambil ulang. p_seen: sidik jari data yang sudah ada di HP.
-- Kalau isinya masih sama, datanya tidak dikirim lagi, jadi hemat kuota dan HP tidak perlu mengolahnya.
create function public.changed_list(p_list text, p_key text, p_seen text default null) returns json
language plpgsql stable set search_path = ''
as $$
declare
  v_data text := case p_list
    when 'kids' then public.kid_list(p_key)::text
    when 'services' then public.service_list(p_key)::text
    when 'attendance' then public.service_attendance(p_key::uuid)::text
    when 'elsewhere' then public.attended_elsewhere(p_key::uuid)::text
  end;
  v_version text := md5(coalesce(v_data, 'null'));
begin
  if v_version = p_seen then
    return json_build_object('version', v_version);
  end if;
  return json_build_object('version', v_version, 'data', v_data::json);
end $$;

-- AN-9: yang ikut terhapus dihitung dari semua periode dan tahun.
create function public.kid_delete_preview(p_kid_id text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'attendance', (select count(*) from public.attendance where kid_id = p_kid_id),
    'points', (select coalesce(sum(total), 0) from public.kid_points where kid_id = p_kid_id)
  )
$$;

-- ---------- Poin dan periode ----------

-- PO-10. Tabel audit_log hanya dibaca superadmin. Fungsi ini membuka bagian poinnya untuk semua petugas.
create function public.point_history(p_kid_id text, p_period text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', h.id, 'at', h.at, 'by', private.staff_name(h.actor), 'role', h.actor_role, 'category', coalesce(h.detail ->> 'kategori', 'gemar'),
      'change', (h.detail ->> 'perubahan')::int, 'reason', h.detail ->> 'sebab', 'service', h.detail ->> 'kegiatan',
      'before', h.detail ->> 'dari', 'after', h.detail ->> 'menjadi'
    ) order by h.at desc, h.id desc), '[]'::jsonb)
    from (
      select * from public.audit_log
      where subject = p_kid_id and action in ('poin_diubah', 'gemar_diubah') and detail ->> 'periode' = p_period
      order by at desc, id desc limit 100
    ) h
  );
end $$;

-- Ditampilkan sebelum periode ditutup.
create function public.period_summary(p_period text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_superadmin() then
    raise exception 'khusus_superadmin' using errcode = '42501';
  end if;
  if p_period is distinct from private.active_period() then
    raise exception 'periode_sudah_ditutup';
  end if;
  return (
    with all_services as (
      select s as service, private.can_move(s) as moving, private.is_open(s.service_date, s.start_time, private.clock()) as open,
        s.service_date + s.start_time as starts
      from public.services s where s.period = p_period
    )
    select jsonb_build_object(
      'next', private.next_period(p_period),
      'services', (select count(*) from all_services where not moving),
      'attendance', (select count(*) from public.attendance a join public.services s on s.id = a.service_id where s.period = p_period),
      'kids', (select count(*) from public.kid_points where period = p_period and total > 0),
      'points', (select coalesce(sum(total), 0) from public.kid_points where period = p_period),
      'open', (select coalesce(jsonb_agg(private.service_json(service) order by starts), '[]'::jsonb) from all_services where open),
      'moving', (select coalesce(jsonb_agg(private.service_json(service) order by starts), '[]'::jsonb) from all_services where moving)
    )
  );
end $$;

-- ---------- Gabung data dobel ----------
-- Aturannya mengikuti tools/bulk-kids/merge-kids.mjs di aplikasi lama:
-- data anak yang dipertahankan dipakai, yang kosong diisi dari data yang dihapus, dan namanya tidak berubah.
-- Absen dipindah, kecuali di kegiatan yang sudah dihadiri keduanya.
-- Data yang masih punya poin ditolak karena penggabungan poin belum punya aturan.

create function private.merge_plan(p_keep text, p_remove text) returns jsonb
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
      from unnest(array['birth_date', 'parent_name', 'mobile', 'school', 'address', 'group_name']) with ordinality c(name, position)
      where to_jsonb(v_keep) ->> c.name is null and to_jsonb(v_remove) ->> c.name is not null
    ) || case
      when exists (select 1 from public.shepherds where kid_id = p_remove) and not exists (select 1 from public.shepherds where kid_id = p_keep)
      then '["shepherd"]'::jsonb else '[]'::jsonb end,
    'has_points', exists (select 1 from public.kid_points where kid_id = p_remove and total > 0)
  );
end $$;

create function public.merge_preview(p_keep text, p_remove text) returns jsonb
language sql stable security definer set search_path = ''
as $$ select private.merge_plan(p_keep, p_remove) $$;

-- p_moved dan p_duplicate dari pratinjau. Kalau ada absen baru di antaranya, penggabungan ditolak.
create function public.merge_kids(p_keep text, p_remove text, p_moved integer, p_duplicate integer) returns void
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
    parent_name = coalesce(parent_name, v_remove.parent_name),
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
