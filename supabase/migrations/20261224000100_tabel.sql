-- Tabel absensi BKR. File yang sama dipakai database Arcadia dan MDL.
-- Nomor aturan (AB-1, PR-4, dan seterusnya) merujuk ke docs/ATURAN-BISNIS.md.

create schema if not exists private;

create type public.app_role as enum ('pembina', 'superadmin');
create type public.account_status as enum ('menunggu', 'aktif', 'nonaktif');

-- Satu baris saja: database ini milik cabang mana.
create table public.app_settings (
  id boolean primary key default true check (id),
  branch text not null check (branch in ('arcadia', 'mdl'))
);

-- AK-1: setiap kakak punya akun sendiri. Selain yang berstatus aktif, tidak ada yang bisa membaca data apa pun.
-- Panjangnya dibatasi karena siapa pun yang punya akun Google bisa mengirim data diri.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'pembina',
  status public.account_status not null default 'menunggu',
  full_name text not null check (length(full_name) between 1 and 100),
  nickname text not null check (length(nickname) between 1 and 30),
  birth_date date not null check (birth_date >= date '1930-01-01'),
  address text not null check (length(address) between 1 and 300),
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  welcomed_at timestamptz
);

create table public.periods (
  name text primary key check (name ~ '^\d{4}-\d{2}$'),
  is_active boolean not null default false,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  check (is_active = (closed_at is null))
);
-- PR-1
create unique index periods_one_active on public.periods (is_active) where is_active;

create table public.kids (
  id text primary key check (id ~ '^[A-Z]{4}-[0-9]{4}$'),
  name text not null check (btrim(name) <> ''),
  birth_date date check (birth_date >= date '2000-01-01'),
  address text,
  mobile text check (mobile ~ '^[0-9]+$'),
  parent_name text,
  school text,
  group_name text,
  card_printed boolean not null default false,
  card_delivered boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Tanda dari HP untuk satu formulir. Kalau jawabannya hilang di jalan lalu dikirim ulang, anaknya tidak tercatat dua kali.
  request_id uuid,
  constraint kids_request unique (request_id),
  -- KR-2
  constraint kids_card_order check (card_printed or not card_delivered)
);
create index kids_name on public.kids (lower(name));

create table public.services (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  name text not null check (btrim(name) <> ''),
  service_date date not null,
  start_time time(0) not null,
  period text references public.periods (name),
  -- X-6: satu-satunya dasar hitungan per periode (Arcadia) atau per tahun (MDL).
  scope text not null generated always as (coalesce(period, (extract(year from service_date))::int::text)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- KG-10
create unique index services_no_duplicate on public.services (lower(btrim(name)), service_date, start_time);
create index services_by_date on public.services (service_date, start_time);
create index services_by_scope on public.services (scope);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  kid_id text not null references public.kids (id) on delete cascade,
  method text not null check (method in ('Scan QR', 'Manual')),
  attended_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  -- AB-2
  constraint attendance_once unique (service_id, kid_id)
);
create index attendance_by_kid on public.attendance (kid_id);

create table public.kid_points (
  kid_id text not null references public.kids (id) on delete cascade,
  period text not null references public.periods (name),
  -- PO-6
  kehadiran integer not null default 0 check (kehadiran >= 0),
  menara_doa integer not null default 0 check (menara_doa >= 0),
  hafalan integer not null default 0 check (hafalan >= 0),
  jiwa_baru integer not null default 0 check (jiwa_baru >= 0),
  aktivitas integer not null default 0 check (aktivitas >= 0),
  -- PO-8: null berarti belum dinilai.
  gemar text check (gemar in ('Sangat Rajin', 'Rajin', 'Kadang', 'Jarang', 'Tidak pernah')),
  -- PO-7 dan PO-9
  total integer not null generated always as (
    kehadiran + menara_doa + hafalan + jiwa_baru + aktivitas
    + case gemar when 'Sangat Rajin' then 360 when 'Rajin' then 300 when 'Kadang' then 150 when 'Jarang' then 100 else 0 end
  ) stored,
  primary key (kid_id, period)
);
create index kid_points_rank on public.kid_points (period, total desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_role public.app_role,
  action text not null,
  subject text not null,
  detail jsonb not null default '{}'::jsonb
);
create index audit_log_recent on public.audit_log (at desc);
create index audit_log_subject on public.audit_log (subject, at desc);
