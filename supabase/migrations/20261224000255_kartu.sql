-- Kartu anak di MDL: batch cetak, laporan kartu hilang atau rusak, dan riwayat kartu setiap anak.
-- Status di tabel kids (card_printed, card_delivered) selalu tentang kartu terakhir anak itu.

create table public.card_batches (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique check (number > 0),
  -- Saat batch mulai dicetak dan isinya dikunci.
  created_at timestamptz not null default now(),
  -- KR-6: kosong selama masa tunggu cetak.
  printed_at timestamptz
);
-- KR-3: hanya satu batch yang dicetak dalam satu waktu.
create unique index card_batches_one_printing on public.card_batches ((true)) where printed_at is null;

create table public.card_prints (
  batch_id uuid not null references public.card_batches (id) on delete cascade,
  kid_id text not null references public.kids (id) on delete cascade,
  -- Kosong untuk kartu pertama.
  reason text check (reason in ('hilang', 'rusak', 'salah_nama')),
  primary key (batch_id, kid_id)
);
create index card_prints_by_kid on public.card_prints (kid_id);

-- KR-7 dan KR-13: uang cetak ulang yang diterima. Biayanya disimpan sendiri supaya tidak ikut berubah kalau tarifnya naik,
-- dan barisnya tetap ada setelah data anaknya dihapus supaya total batch lama tidak berkurang.
create table public.card_payments (
  id bigint generated always as identity primary key,
  kid_id text references public.kids (id) on delete set null,
  reason text not null check (reason in ('hilang', 'rusak')),
  fee integer not null check (fee > 0),
  paid_on date not null,
  paid_with text not null check (paid_with in ('cash', 'transfer')),
  recorded_at timestamptz not null default now(),
  recorded_by uuid default auth.uid(),
  recorded_role public.app_role,
  -- Batch tempat kartu barunya dicetak. Kosong selama masih menunggu, dan kosong lagi kalau batch-nya dibatalkan.
  batch_id uuid references public.card_batches (id) on delete set null,
  -- Laporannya dibatalkan, jadi uangnya tidak dihitung.
  cancelled_at timestamptz
);
create index card_payments_by_kid on public.card_payments (kid_id);
create index card_payments_by_batch on public.card_payments (batch_id);

-- KR-4, KR-7, dan KR-12: laporan yang belum dicetak ulang, paling banyak satu per anak. Barisnya hilang setelah kartu barunya jadi.
create table public.card_requests (
  kid_id text primary key references public.kids (id) on delete cascade,
  reason text not null check (reason in ('hilang', 'rusak', 'salah_nama')),
  requested_at timestamptz not null default now(),
  payment_id bigint references public.card_payments (id),
  constraint card_requests_paid check ((reason = 'salah_nama') = (payment_id is null))
);

-- KR-9: hanya ditambah, tidak pernah diubah.
create table public.card_events (
  id bigint generated always as identity primary key,
  kid_id text not null references public.kids (id) on delete cascade,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  actor_role public.app_role,
  kind text not null check (kind in ('dicetak', 'dicetak_ulang', 'diambil', 'batal_diambil', 'hilang', 'rusak', 'salah_nama', 'laporan_dibatalkan')),
  batch_number integer,
  payment_id bigint references public.card_payments (id),
  -- Terisi kalau catatannya berasal dari data dobel yang sudah digabung.
  old_kid_id text
);
create index card_events_by_kid on public.card_events (kid_id, id);

-- KR-5
create function private.card_min_days() returns integer language sql immutable set search_path = '' as $$ select 4 $$;
create function private.card_since() returns date
language sql stable set search_path = ''
as $$ select (private.today() - interval '2 months')::date $$;
-- KR-7, dalam rupiah.
create function private.card_fee() returns integer language sql immutable set search_path = '' as $$ select 20000 $$;

create function private.require_cards() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  if private.branch() <> 'mdl' then
    raise exception 'kartu_tidak_tersedia' using errcode = '22023';
  end if;
end $$;

-- Setiap anak yang menunggu kartu dan tidak sedang dicetak. ready: masuk batch berikutnya.
-- Dua kegiatan di hari yang sama dihitung sekali hadir, sama seperti LP-4.
create function private.waiting_cards() returns table (kid_id text, reason text, days integer, ready boolean)
language sql stable security definer set search_path = ''
as $$
  select k.id, r.reason, coalesce(d.days, 0), r.kid_id is not null or coalesce(d.days, 0) >= private.card_min_days()
  from public.kids k
  left join public.card_requests r on r.kid_id = k.id
  left join (
    select a.kid_id, count(distinct s.service_date)::int as days
    from public.attendance a join public.services s on s.id = a.service_id
    where s.service_date between private.card_since() and private.today()
    group by a.kid_id
  ) d on d.kid_id = k.id
  where (not k.card_printed or r.kid_id is not null)
    and not exists (
      select 1 from public.card_prints p join public.card_batches b on b.id = p.batch_id
      where p.kid_id = k.id and b.printed_at is null
    )
$$;

-- Batch tempat kartu terakhir setiap anak dicetak.
create function private.current_cards() returns table (kid_id text, batch_id uuid, number integer, printed_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select distinct on (p.kid_id) p.kid_id, b.id, b.number, b.printed_at
  from public.card_prints p join public.card_batches b on b.id = p.batch_id
  where b.printed_at is not null
  order by p.kid_id, b.printed_at desc, b.number desc
$$;

create function private.next_batch_number() returns integer
language sql stable security definer set search_path = ''
as $$ select coalesce(max(number), 0) + 1 from public.card_batches $$;

create function public.card_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return jsonb_build_object(
    'next_number', private.next_batch_number(),
    'min_days', private.card_min_days(),
    'waiting', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'days', w.days, 'ready', w.ready,
        'reason', w.reason, 'paid_on', p.paid_on, 'paid_with', p.paid_with
      ) order by (w.reason is null), w.days desc, lower(k.name)), '[]'::jsonb)
      from private.waiting_cards() w join public.kids k on k.id = w.kid_id
      left join public.card_requests r on r.kid_id = k.id
      left join public.card_payments p on p.id = r.payment_id
    ),
    'batches', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'number', b.number, 'created_at', b.created_at, 'printed_at', b.printed_at, 'kids', c.kids, 'undelivered', c.undelivered
      ) order by b.number desc), '[]'::jsonb)
      from public.card_batches b cross join lateral (
        select count(*) as kids, count(*) filter (where cur.batch_id = b.id and not k.card_delivered) as undelivered
        from public.card_prints p join public.kids k on k.id = p.kid_id
        left join private.current_cards() cur on cur.kid_id = p.kid_id
        where p.batch_id = b.id
      ) c
    )
  );
end $$;

create function public.card_batch(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return (
    select jsonb_build_object(
      'id', b.id, 'number', b.number, 'created_at', b.created_at, 'printed_at', b.printed_at,
      'kids', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', k.id, 'name', k.name, 'reason', p.reason, 'delivered', k.card_delivered,
          -- Kartunya sudah diganti kartu dari batch yang lebih baru.
          'replaced_by', case when b.printed_at is not null and cur.batch_id <> b.id then cur.number end
        ) order by lower(k.name)), '[]'::jsonb)
        from public.card_prints p join public.kids k on k.id = p.kid_id
        left join private.current_cards() cur on cur.kid_id = p.kid_id
        where p.batch_id = b.id
      )
    )
    from public.card_batches b where b.id = p_id
  );
end $$;

create function public.kid_card(p_kid_id text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return jsonb_build_object(
    'fee', private.card_fee(),
    'min_days', private.card_min_days(),
    'next_number', private.next_batch_number(),
    'waiting', (select jsonb_build_object('days', days, 'ready', ready) from private.waiting_cards() where kid_id = p_kid_id),
    'request', (select reason from public.card_requests where kid_id = p_kid_id),
    'printing', (
      select jsonb_build_object('id', b.id, 'number', b.number)
      from public.card_prints p join public.card_batches b on b.id = p.batch_id
      where p.kid_id = p_kid_id and b.printed_at is null
    ),
    'last_batch', (
      select jsonb_build_object('id', batch_id, 'number', number, 'printed_at', printed_at)
      from private.current_cards() where kid_id = p_kid_id
    ),
    'history', (
      select coalesce(jsonb_agg(to_jsonb(e) - 'kid_id' - 'actor' - 'payment_id' || jsonb_build_object(
        'by', private.staff_name(e.actor), 'fee', p.fee, 'paid_on', p.paid_on, 'paid_with', p.paid_with
      ) order by e.at desc, e.id desc), '[]'::jsonb)
      from public.card_events e left join public.card_payments p on p.id = e.payment_id where e.kid_id = p_kid_id
    )
  );
end $$;

-- KR-3 dan KR-5. Semua anak yang siap ikut dicetak. p_kids adalah jumlah yang dilihat petugas. Hasilnya ID batch baru.
create function public.start_card_batch(p_kids integer) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_kids integer;
begin
  perform private.require_cards();
  -- Dua petugas yang menekan tombolnya bersamaan tidak boleh menghasilkan dua batch.
  lock table public.card_batches in share row exclusive mode;
  if exists (select 1 from public.card_batches where printed_at is null) then
    raise exception 'batch_masih_dicetak' using errcode = '22023';
  end if;
  insert into public.card_batches (number, created_at) values (private.next_batch_number(), private.clock()) returning id into v_id;
  insert into public.card_prints (batch_id, kid_id, reason) select v_id, kid_id, reason from private.waiting_cards() where ready;
  get diagnostics v_kids = row_count;
  if v_kids = 0 then
    raise exception 'batch_kosong' using errcode = '22023';
  end if;
  if v_kids is distinct from p_kids then
    raise exception 'data_berubah';
  end if;
  -- KR-13
  update public.card_payments set batch_id = v_id
  where id in (select r.payment_id from public.card_requests r join public.card_prints p on p.kid_id = r.kid_id and p.batch_id = v_id);
  return v_id;
end $$;

create function private.printing_batch(p_id uuid) returns public.card_batches
language plpgsql security definer set search_path = ''
as $$
declare
  v_batch public.card_batches;
begin
  perform private.require_cards();
  select * into v_batch from public.card_batches where id = p_id for update;
  if v_batch.id is null then
    raise exception 'sudah_tidak_ada' using errcode = '22023';
  end if;
  if v_batch.printed_at is not null then
    raise exception 'batch_sudah_dicetak' using errcode = '22023';
  end if;
  return v_batch;
end $$;

-- KR-6: status semua anak di batch ini berubah sekaligus, dan batch berikutnya terbuka.
create function public.mark_batch_printed(p_id uuid, p_kids integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_batch public.card_batches := private.printing_batch(p_id);
  v_ids text[];
begin
  select array_agg(kid_id) into v_ids from public.card_prints where batch_id = p_id;
  if coalesce(cardinality(v_ids), 0) <> p_kids or p_kids = 0 then
    raise exception 'data_berubah';
  end if;
  update public.card_batches set printed_at = private.clock() where id = p_id;
  insert into public.card_events (kid_id, at, actor_role, kind, batch_number)
  select kid_id, private.clock(), private.my_role(), case when reason is null then 'dicetak' else 'dicetak_ulang' end, v_batch.number
  from public.card_prints where batch_id = p_id;
  -- KR-7: kartu baru harus diambil lagi.
  update public.kids set card_printed = true, card_delivered = false where id = any (v_ids);
  delete from public.card_requests where kid_id = any (v_ids);
  perform private.log('batch_dicetak', p_id::text, jsonb_build_object('nomor', v_batch.number, 'kartu', p_kids));
end $$;

create function public.remove_from_batch(p_id uuid, p_kid_id text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.printing_batch(p_id);
  delete from public.card_prints where batch_id = p_id and kid_id = p_kid_id;
  update public.card_payments set batch_id = null where batch_id = p_id and id = (select payment_id from public.card_requests where kid_id = p_kid_id);
end $$;

create function public.cancel_card_batch(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.printing_batch(p_id);
  delete from public.card_batches where id = p_id;
end $$;

-- KR-4, KR-7, dan KR-12. Biayanya ditentukan database, bukan aplikasi. Kartu yang salah nama gratis, jadi tanpa tanggal dan cara bayar.
create function public.report_card(p_kid_id text, p_reason text, p_paid_on date, p_paid_with text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_payment bigint;
begin
  perform private.require_cards();
  if not exists (select 1 from public.kids where id = p_kid_id and card_printed) then
    raise exception 'kartu_belum_dicetak' using errcode = '22023';
  end if;
  if p_reason <> 'salah_nama' then
    if p_paid_on is null or p_paid_on > private.today() or p_paid_on < private.today() - 366 then
      raise exception 'tanggal_bayar_salah' using errcode = '22023';
    end if;
    insert into public.card_payments (kid_id, reason, fee, paid_on, paid_with, recorded_at, recorded_role)
    values (p_kid_id, p_reason, private.card_fee(), p_paid_on, p_paid_with, private.clock(), private.my_role())
    returning id into v_payment;
  end if;
  insert into public.card_requests (kid_id, reason, requested_at, payment_id)
  values (p_kid_id, p_reason, private.clock(), v_payment)
  on conflict (kid_id) do nothing;
  -- Laporan kedua ditolak supaya biayanya tidak tercatat dua kali.
  if not found then
    raise exception 'kartu_sudah_dilaporkan' using errcode = '22023';
  end if;
  insert into public.card_events (kid_id, at, actor_role, kind, payment_id)
  values (p_kid_id, private.clock(), private.my_role(), p_reason, v_payment);
  perform private.log('kartu_dilaporkan', p_kid_id, jsonb_build_object('sebab', p_reason) || case when v_payment is null then '{}'::jsonb
    else jsonb_build_object('biaya', private.card_fee(), 'dibayar', p_paid_on, 'cara', p_paid_with) end);
end $$;

create function public.cancel_card_report(p_kid_id text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_payment bigint;
begin
  perform private.require_cards();
  if exists (
    select 1 from public.card_prints p join public.card_batches b on b.id = p.batch_id where p.kid_id = p_kid_id and b.printed_at is null
  ) then
    raise exception 'kartu_sudah_masuk_batch' using errcode = '22023';
  end if;
  delete from public.card_requests where kid_id = p_kid_id returning payment_id into v_payment;
  if found then
    -- KR-13
    update public.card_payments set cancelled_at = private.clock() where id = v_payment;
    insert into public.card_events (kid_id, at, actor_role, kind) values (p_kid_id, private.clock(), private.my_role(), 'laporan_dibatalkan');
    perform private.log('laporan_kartu_dibatalkan', p_kid_id);
  end if;
end $$;

-- KR-13. Dijumlahkan di aplikasi, supaya totalnya mengikuti filter yang sedang dipakai.
-- batch kosong: laporannya dibatalkan, atau data anaknya dihapus sebelum kartunya dicetak.
create function public.card_payment_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'kid_id', p.kid_id, 'name', k.name, 'reason', p.reason, 'fee', p.fee, 'paid_on', p.paid_on, 'paid_with', p.paid_with,
      'recorded_at', p.recorded_at, 'by', private.staff_name(p.recorded_by), 'actor_role', p.recorded_role, 'cancelled', p.cancelled_at is not null,
      'batch', case
        when b.id is not null then jsonb_build_object('number', b.number, 'started', true, 'printed_at', b.printed_at)
        when r.kid_id is not null then jsonb_build_object('number', private.next_batch_number(), 'started', false, 'printed_at', null)
      end
    ) order by p.paid_on desc, p.id desc), '[]'::jsonb)
    from public.card_payments p left join public.kids k on k.id = p.kid_id
    left join public.card_batches b on b.id = p.batch_id
    left join public.card_requests r on r.payment_id = p.id
  );
end $$;

-- KR-9: mencatat kapan kartu diambil. Tanda yang hilang karena kartu baru dicetak tidak dicatat sebagai pembatalan.
create function private.card_delivered_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.card_delivered or (
    select kind from public.card_events where kid_id = new.id order by at desc, id desc limit 1
  ) = 'diambil' then
    insert into public.card_events (kid_id, at, actor_role, kind)
    values (new.id, private.clock(), private.my_role(), case when new.card_delivered then 'diambil' else 'batal_diambil' end);
  end if;
  return null;
end $$;
create trigger kids_card_delivered after update of card_delivered on public.kids
  for each row when (old.card_delivered is distinct from new.card_delivered) execute function private.card_delivered_event();
