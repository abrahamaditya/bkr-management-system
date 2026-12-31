-- KR-9: anak yang kartunya pernah dicetak tetap tercatat dicetak ulang walaupun alasannya kosong. Selebihnya sama dengan sebelumnya.
create or replace function public.mark_batch_printed(p_id uuid, p_kids integer) returns void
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
  insert into public.card_events (kid_id, at, actor_role, kind, batch_number)
  select n.kid_id, private.clock(), private.my_role(),
    case when n.reason is not null or exists (
      select 1 from public.card_prints p join public.card_batches b on b.id = p.batch_id where p.kid_id = n.kid_id and b.printed_at is not null
    ) then 'dicetak_ulang' else 'dicetak' end,
    v_batch.number
  from public.card_prints n where n.batch_id = p_id;
  update public.card_batches set printed_at = private.clock() where id = p_id;
  -- KR-7: kartu baru harus diambil lagi.
  update public.kids set card_printed = true, card_delivered = false where id = any (v_ids);
  delete from public.card_requests where kid_id = any (v_ids);
  perform private.log('batch_dicetak', p_id::text, jsonb_build_object('nomor', v_batch.number, 'kartu', p_kids));
end $$;
