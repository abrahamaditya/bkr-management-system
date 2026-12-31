-- KR-5: kartu pertama untuk anak yang hadir minimal 4 hari dalam 2 bulan terakhir, belum 11 tahun, dan datanya lengkap.
-- Umurnya dihitung per 1 Juli tahun ajaran ini, karena anak yang sudah 11 tahun di awal tahun ajaran biasanya kelas 6 SD atau lebih.
create function private.card_age_limit() returns integer language sql immutable set search_path = '' as $$ select 11 $$;
create function private.school_year() returns date
language sql stable set search_path = ''
as $$ select make_date(extract(year from t.day)::int - (extract(month from t.day) < 7)::int, 7, 1) from (select private.today() as day) t $$;

-- Sekolah boleh kosong, sama seperti "Cukup Lengkap" di AN-14, karena balita belum bersekolah.
create function private.card_missing(k public.kids) returns text[]
language sql immutable set search_path = ''
as $$ select array_remove(private.missing(k), 'school') $$;

-- KR-14: anak 11 tahun ke atas yang belum kelas 6 dan tetap dicetak kartunya. Hanya berlaku di tahun ajaran itu.
create table public.card_age_passes (
  kid_id text primary key references public.kids (id) on delete cascade,
  school_year date not null
);
alter table public.card_age_passes enable row level security;
revoke all on table public.card_age_passes from anon, authenticated;

-- ready: masuk batch berikutnya. old: sudah melewati batas umur. missing: kolom yang masih harus diisi.
-- Cetak ulang (KR-4) tidak memakai syarat ini, karena anaknya sudah punya kartu.
drop function private.waiting_cards();
create function private.waiting_cards() returns table (kid_id text, reason text, days integer, ready boolean, old boolean, allowed boolean, missing text[])
language sql stable security definer set search_path = ''
as $$
  select w.id, w.reason, w.days,
    w.requested or (w.days >= private.card_min_days() and (not w.old or w.allowed) and cardinality(w.missing) = 0),
    w.old, w.allowed, w.missing
  from (
    select k.id, r.reason, r.kid_id is not null as requested, coalesce(d.days, 0) as days,
      coalesce(k.birth_date <= y.oldest, false) as old, p.kid_id is not null as allowed, private.card_missing(k) as missing
    from public.kids k
    cross join (
      select private.school_year() as start, (private.school_year() - make_interval(years => private.card_age_limit()))::date as oldest
    ) y
    left join public.card_requests r on r.kid_id = k.id
    left join public.card_age_passes p on p.kid_id = k.id and p.school_year = y.start
    left join (
      select a.kid_id, count(distinct s.service_date)::int as days
      from public.attendance a join public.services s on s.id = a.service_id
      where s.service_date between private.card_since() and private.today()
      group by a.kid_id
    ) d on d.kid_id = k.id
    where (not k.card_printed or r.kid_id is not null)
      and not exists (
        select 1 from public.card_prints c join public.card_batches b on b.id = c.batch_id
        where c.kid_id = k.id and b.printed_at is null
      )
  ) w
$$;

revoke all on function private.card_age_limit(), private.school_year(), private.card_missing(public.kids), private.waiting_cards() from public, anon, authenticated;

-- Kedua fungsi baca di bawah ikut membawa syarat yang belum terpenuhi. Selebihnya sama dengan sebelumnya.
create or replace function public.card_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return jsonb_build_object(
    'next_number', private.next_batch_number(),
    'min_days', private.card_min_days(),
    'age_limit', private.card_age_limit(),
    'school_year', private.school_year(),
    'waiting', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', k.name, 'birth_date', k.birth_date, 'days', w.days, 'ready', w.ready,
        'old', w.old, 'allowed', w.allowed, 'missing', to_jsonb(w.missing),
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

create or replace function public.kid_card(p_kid_id text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  return jsonb_build_object(
    'fee', private.card_fee(),
    'min_days', private.card_min_days(),
    'age_limit', private.card_age_limit(),
    'school_year', private.school_year(),
    'next_number', private.next_batch_number(),
    'waiting', (
      select jsonb_build_object('days', days, 'ready', ready, 'old', old, 'allowed', allowed, 'missing', to_jsonb(missing))
      from private.waiting_cards() where kid_id = p_kid_id
    ),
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

-- KR-14
create function public.allow_card(p_kid_id text, p_allowed boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_cards();
  if p_allowed then
    insert into public.card_age_passes (kid_id, school_year) values (p_kid_id, private.school_year())
    on conflict (kid_id) do update set school_year = excluded.school_year;
  else
    delete from public.card_age_passes where kid_id = p_kid_id;
  end if;
  perform private.log(case when p_allowed then 'kartu_tetap_dicetak' else 'kartu_tidak_dicetak' end, p_kid_id);
end $$;
revoke all on function public.allow_card(text, boolean) from public, anon;
grant execute on function public.allow_card(text, boolean) to authenticated;
