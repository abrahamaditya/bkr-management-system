-- AN-7: ID baru tidak pernah sama dengan ID anak yang ada, atau bekas anak yang sudah dihapus atau digabung, karena kartunya mungkin masih beredar.
create or replace function private.new_kid_id() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id text;
begin
  loop
    select string_agg(chr(65 + floor(random() * 26)::int), '') into v_id from generate_series(1, 4);
    v_id := v_id || '-' || lpad(floor(random() * 10000)::int::text, 4, '0');
    -- Pendaftaran lain yang kebetulan mendapat ID yang sama menunggu di sini, lalu mencari ID lain.
    perform pg_advisory_xact_lock(hashtextextended('kid_id:' || v_id, 0));
    -- Setiap anak yang dihapus atau digabung meninggalkan ID-nya di audit_log.
    exit when not exists (select 1 from public.kids where id = v_id)
      and not exists (select 1 from public.audit_log where subject = v_id);
  end loop;
  return v_id;
end $$;
