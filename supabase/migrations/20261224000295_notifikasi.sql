-- Menerbitkan jadwal (JD-11) dan notifikasi ke HP kakak pembina (NT-1 sampai NT-7). Hanya MDL.
-- Database menyiapkan isinya di tabel notices, lalu Edge Function kirim-notifikasi yang mengirim.

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Hanya alamat layanan push milik browser, supaya pengirim tidak bisa disuruh menghubungi alamat lain.
  endpoint text not null unique
    check (endpoint ~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  p256dh text not null,
  auth text not null,
  silent boolean not null default false,
  label text not null default '',
  seen_at timestamptz not null
);
create index push_devices_by_user on public.push_devices (user_id);

-- Tanpa baris di sini, semua jenis notifikasi menyala.
create table public.notice_choices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  jadwal boolean not null,
  besok boolean not null,
  doa boolean not null
);

create table public.notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('jadwal', 'besok', 'doa', 'coba')),
  -- NT-4: satu pengingat hanya dibuat sekali, walaupun diperiksa setiap menit.
  key text not null,
  data jsonb not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  taken_at timestamptz,
  tries integer not null default 0,
  done_at timestamptz,
  unique (user_id, kind, key)
);
create index notices_waiting on public.notices (id) where done_at is null;

-- Alamat Edge Function. Kosong selama notifikasi belum dipasang.
create table private.sender (
  only_row boolean primary key default true check (only_row),
  url text not null check (url ~ '^https?://')
);

create function private.wants(p_user uuid, p_kind text) returns boolean
language sql stable set search_path = ''
as $$
  select exists (select 1 from public.push_devices where user_id = p_user)
    and coalesce((select (to_jsonb(c) ->> p_kind)::boolean from public.notice_choices c where user_id = p_user), true)
$$;

create function private.wake_sender() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
begin
  select url into v_url from private.sender;
  if v_url is not null and exists (select 1 from public.notices where done_at is null and tries < 5 and expires_at > private.clock()) then
    perform net.http_post(url := v_url);
  end if;
end $$;

-- Tugas satu pembina di satu bulan, diringkas jadi satu sidik.
create function private.roster_prints(p_month date) returns table (helper_id uuid, print text, days jsonb)
language sql stable set search_path = ''
as $$
  select e.helper_id,
    md5(string_agg(concat_ws('|', e.day, b.start_time, b.name, r.name), E'\n' order by e.day, b.start_time, b.name, r.position, r.name)),
    jsonb_agg(distinct e.day)
  from public.roster_entries e
  join public.roster_rows r on r.id = e.row_id
  join public.roster_blocks b on b.id = r.block_id
  where e.helper_id is not null and e.day >= p_month and e.day < p_month + interval '1 month'
  group by e.helper_id
$$;

-- Siapa yang perlu dikabari: tugasnya berbeda dari yang terakhir dikabarkan. days null berarti tugasnya sudah tidak ada.
create function private.roster_news(p_month date) returns table (helper_id uuid, name text, days jsonb, user_id uuid)
language sql stable set search_path = ''
as $$
  select h.id, h.name, p.days, a.user_id
  from (select * from private.roster_prints(p_month)) p
  full join (
    select key::uuid as helper_id, value as print
    from public.roster_publications r, jsonb_each_text(r.told) where r.month = p_month
  ) t using (helper_id)
  join public.helpers h on h.id = helper_id
  left join public.profiles a on a.helper_id = h.id and a.status = 'aktif'
  where p.print is distinct from t.print
$$;

create function private.month_start(p_month text) returns date
language sql immutable set search_path = ''
as $$ select (p_month || '-01')::date $$;

-- Isi dialog Terbitkan. reached: akunnya aktif dan notifikasinya menyala di paling sedikit satu HP.
create function public.roster_news(p_month text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_roster_editor();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', n.name, 'removed', n.days is null, 'reached', n.user_id is not null and private.wants(n.user_id, 'jadwal')
    ) order by lower(n.name)), '[]'::jsonb)
    from private.roster_news(private.month_start(p_month)) n
  );
end $$;

-- JD-11 dan NT-1. Dipakai juga setelah jadwal yang sudah terbit diubah: yang dikabari hanya yang tugasnya berubah.
create function public.publish_roster(p_month text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_month date := private.month_start(p_month);
  v_new boolean;
  v_now timestamptz := private.clock();
begin
  perform private.require_roster_editor();
  if v_month + interval '1 month' <= private.today() then
    raise exception 'jadwal_sudah_lewat' using errcode = '22023';
  end if;
  if not exists (select 1 from private.roster_prints(v_month)) then
    raise exception 'jadwal_masih_kosong' using errcode = '22023';
  end if;
  insert into public.roster_publications (month, published_at) values (v_month, v_now) on conflict (month) do nothing;
  v_new := found;
  perform 1 from public.roster_publications where month = v_month for update;
  insert into public.notices (user_id, kind, key, data, created_at, expires_at)
  select n.user_id, 'jadwal', concat(v_month, ' ', v_now), jsonb_build_object('month', p_month, 'new', v_new, 'days', coalesce(n.days, '[]'::jsonb)),
    v_now, v_now + interval '2 days'
  from private.roster_news(v_month) n where n.user_id is not null and private.wants(n.user_id, 'jadwal');
  update public.roster_publications
  set told = (select jsonb_object_agg(helper_id, print) from private.roster_prints(v_month)) where month = v_month;
  if v_new then
    perform private.log('jadwal_terbit', p_month);
  end if;
  perform private.wake_sender();
end $$;

-- NT-2 dan NT-3. Jam 18.00 sehari sebelumnya, dan 5 menit sebelum doa persiapan (30 menit sebelum ibadah).
-- Yang izin di tanggal itu tidak diingatkan.
create function private.queue_reminders() returns void
language sql security definer set search_path = ''
as $$
  with moment as (
    select private.clock() as at, private.today() as day
  ), services as (
    select p.user_id, e.day, b.id, b.start_time, (e.day + b.start_time) at time zone 'Asia/Jakarta' - interval '30 minutes' as prayer_at,
      jsonb_build_object('name', b.name, 'time', to_char(b.start_time, 'HH24:MI'), 'prayer', to_char(b.start_time - interval '30 minutes', 'HH24:MI'),
        'tasks', jsonb_agg(jsonb_build_object('name', r.name, 'note', r.note) order by r.position)) as service
    from moment
    join public.roster_entries e on e.day between moment.day and moment.day + 1
    join public.roster_rows r on r.id = e.row_id
    join public.roster_blocks b on b.id = r.block_id
    join public.profiles p on p.helper_id = e.helper_id and p.status = 'aktif'
    where private.is_published(e.day)
      and not exists (select 1 from public.helper_leaves l where l.helper_id = e.helper_id and l.day = e.day)
    group by p.user_id, e.day, b.id
  )
  insert into public.notices (user_id, kind, key, data, created_at, expires_at)
  select user_id, 'doa', concat(s.day, ' ', id), jsonb_build_object('day', s.day, 'service', service), at, prayer_at + interval '5 minutes'
  from services s join moment on at >= prayer_at - interval '5 minutes' and at < prayer_at
  where private.wants(user_id, 'doa')
  union all
  select user_id, 'besok', s.day::text, jsonb_build_object('day', s.day, 'services', jsonb_agg(service order by start_time),
      'dress_code', (select dress_code from public.roster_days i where i.day = s.day)),
    at, s.day::timestamp at time zone 'Asia/Jakarta'
  from services s join moment on s.day = moment.day + 1 and (at at time zone 'Asia/Jakarta')::time >= '18:00'
  where private.wants(user_id, 'besok')
  group by user_id, s.day, at
  on conflict do nothing
$$;

-- Dijalankan pg_cron setiap menit.
create function private.notice_tick() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.branch() = 'mdl' then
    perform private.queue_reminders();
    delete from public.notices where created_at < private.clock() - interval '60 days';
    perform private.wake_sender();
  end if;
end $$;

-- Dipakai sekali waktu memasang notifikasi. Alamatnya https://<project>.supabase.co/functions/v1/kirim-notifikasi
create function private.setup_push(p_url text) returns void
language plpgsql set search_path = ''
as $$
begin
  -- Diperiksa dulu: create extension if not exists yang diulang di sesi yang sama membuat server Postgres Supabase 17.12 crash.
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    create extension pg_net with schema extensions;
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    create extension pg_cron with schema pg_catalog;
  end if;
  insert into private.sender (url) values (p_url) on conflict (only_row) do update set url = excluded.url;
  perform cron.schedule('pengingat-pelayanan', '* * * * *', 'select private.notice_tick()');
  perform cron.schedule('bersihkan-catatan-cron', '0 3 * * *', $sql$delete from cron.job_run_details where end_time < now() - interval '3 days'$sql$);
end $$;

-- Pengirim mengambil yang siap dikirim. Yang gagal dicoba lagi setelah 2 menit, paling banyak 5 kali.
create function public.take_notices() returns jsonb
language sql security definer set search_path = ''
as $$
  with taken as (
    update public.notices set taken_at = private.clock(), tries = tries + 1
    where id in (
      select id from public.notices
      where done_at is null and tries < 5 and expires_at > private.clock() and (taken_at is null or taken_at < private.clock() - interval '2 minutes')
      order by id limit 200 for update skip locked
    ) returning *
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'key', t.key, 'data', t.data, 'expires_at', t.expires_at,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'silent', d.silent)), '[]'::jsonb)
      from public.push_devices d where d.user_id = t.user_id and (t.kind <> 'coba' or d.endpoint = t.data ->> 'endpoint'))
  ) order by t.id), '[]'::jsonb)
  from taken t
$$;

-- p_gone: HP yang sudah mencabut izinnya, jadi tidak perlu dikirimi lagi.
create function public.finish_notices(p_done bigint[], p_gone uuid[]) returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_devices where id = any (p_gone);
  update public.notices set done_at = private.clock() where id = any (p_done);
$$;

create function private.require_notices() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  if private.branch() <> 'mdl' then
    raise exception 'jadwal_tidak_tersedia' using errcode = '22023';
  end if;
end $$;

-- on: HP dengan alamat ini terdaftar atas nama akun yang sedang masuk.
create function public.push_settings(p_endpoint text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_notices();
  return (
    select jsonb_build_object(
      'linked', exists (select 1 from public.profiles where user_id = me and helper_id is not null),
      'on', exists (select 1 from public.push_devices where user_id = me and endpoint = p_endpoint),
      'silent', coalesce((select silent from public.push_devices where user_id = me and endpoint = p_endpoint), false),
      'jadwal', coalesce(c.jadwal, true), 'besok', coalesce(c.besok, true), 'doa', coalesce(c.doa, true))
    from (select (select auth.uid()) as me) m left join public.notice_choices c on c.user_id = me
  );
end $$;

-- Satu browser hanya milik satu akun: yang terakhir masuk.
create function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text, p_silent boolean, p_label text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_notices();
  insert into public.push_devices (user_id, endpoint, p256dh, auth, silent, label, seen_at)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, p_silent, left(p_label, 80), private.clock())
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    silent = excluded.silent, label = excluded.label, seen_at = excluded.seen_at;
end $$;

create function public.remove_push_device(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$ delete from public.push_devices where endpoint = p_endpoint and user_id = (select auth.uid()) $$;

create function public.save_notice_choices(p_jadwal boolean, p_besok boolean, p_doa boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_notices();
  insert into public.notice_choices (user_id, jadwal, besok, doa) values ((select auth.uid()), p_jadwal, p_besok, p_doa)
  on conflict (user_id) do update set jadwal = excluded.jadwal, besok = excluded.besok, doa = excluded.doa;
end $$;

-- Contoh notifikasi, hanya ke HP yang memintanya.
create function public.send_sample_notice(p_endpoint text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_now timestamptz := private.clock();
begin
  perform private.require_notices();
  if not exists (select 1 from public.push_devices where user_id = v_user and endpoint = p_endpoint) then
    raise exception 'notifikasi_belum_menyala' using errcode = '22023';
  end if;
  if (select count(*) from public.notices where user_id = v_user and kind = 'coba' and created_at > v_now - interval '10 minutes') >= 5 then
    raise exception 'contoh_terlalu_sering' using errcode = '22023';
  end if;
  insert into public.notices (user_id, kind, key, data, created_at, expires_at)
  values (v_user, 'coba', gen_random_uuid()::text, jsonb_build_object('endpoint', p_endpoint), v_now, v_now + interval '5 minutes');
  perform private.wake_sender();
end $$;
