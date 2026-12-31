-- PB-7: Ibadah Reguler VI dilayani Pasukan 6. Untuk database baru lewat format awalnya, untuk yang sudah berisi langsung di jadwalnya.
create or replace function private.default_roster() returns void
language sql set search_path = ''
as $$
  select private.roster_januari_2027();
  insert into public.roster_rows (block_id, position, section, duty, name, note)
  select id, t.position, 'Laporan', 'Laporan', t.name, 'Membuat laporan ibadah'
  from public.roster_blocks, (values (45, 'Hitung Persembahan'), (46, 'Pencatat Laporan')) t(position, name)
  where roster_blocks.name = 'Ibadah Reguler VI' and special_date is null;
  update public.roster_blocks set team = 'Pasukan 6' where name = 'Ibadah Reguler VI' and team is null;
$$;

-- Yang sudah ditunjuk mengurus ibadahnya ikut menjadi anggota.
update public.helpers h set teams = h.teams || 'Pasukan 6'::text
where not 'Pasukan 6' = any (h.teams)
  and exists (select 1 from public.report_posts p where p.helper_id = h.id and p.service_name = 'Ibadah Reguler VI')
  and exists (select 1 from public.roster_blocks where name = 'Ibadah Reguler VI' and team is null and special_date is null and not removed);
update public.roster_blocks set team = 'Pasukan 6' where name = 'Ibadah Reguler VI' and team is null;
