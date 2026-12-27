-- Siapa boleh apa. Supabase memberi izin luas ke tabel baru, jadi semuanya dicabut dulu.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on schema private from public;

-- Tabel yang dibuat migrasi berikutnya juga tertutup sampai diberi izin.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.periods enable row level security;
alter table public.kids enable row level security;
alter table public.services enable row level security;
alter table public.attendance enable row level security;
alter table public.kid_points enable row level security;
alter table public.audit_log enable row level security;
alter table public.card_batches enable row level security;
alter table public.card_prints enable row level security;
alter table public.card_requests enable row level security;
alter table public.card_payments enable row level security;
alter table public.card_events enable row level security;
alter table public.helpers enable row level security;
alter table public.helper_leaves enable row level security;
alter table public.roster_blocks enable row level security;
alter table public.roster_rows enable row level security;
alter table public.roster_days enable row level security;
alter table public.roster_entries enable row level security;
alter table public.shepherds enable row level security;
alter table public.roster_publications enable row level security;
alter table public.push_devices enable row level security;
alter table public.notice_choices enable row level security;
alter table public.notices enable row level security;

grant usage on schema private to authenticated;
grant execute on function private.is_staff(), private.is_superadmin(), private.new_kid_id(),
  private.clock(), private.today(), private.active_period(), private.is_locked(text), private.completeness(public.kids), private.missing(public.kids),
  private.service_json(public.services), private.service_json(public.services, boolean, bigint), private.reported_services(text, date, date, text[]), private.kid_days(text, date, date, text[]),
  private.current_cards(), private.pending_accounts(),
  private.clean_list(text[]), private.is_special_day(date), private.block_json(public.roster_blocks, date, date)
  to authenticated;

-- AK-13: tabel profiles tidak dibuka sama sekali. Semuanya lewat fungsi di 20261224000280_akun.sql.
-- GB-3: begitu juga tabel shepherds, lewat fungsi di 20261224000290_gembala.sql.
-- NT-5: dan tabel notifikasi, lewat fungsi di 20261224000295_notifikasi.sql.

-- AK-3: semua akun aktif membaca data cabangnya.
grant select on public.periods, public.kids, public.services, public.attendance, public.kid_points to authenticated;
create policy periods_read on public.periods for select to authenticated using ((select private.is_staff()));
create policy kids_read on public.kids for select to authenticated using ((select private.is_staff()));
create policy services_read on public.services for select to authenticated using ((select private.is_staff()));
create policy attendance_read on public.attendance for select to authenticated using ((select private.is_staff()));
create policy kid_points_read on public.kid_points for select to authenticated using ((select private.is_staff()));

-- AK-3: menambah dan mengubah anak dan kegiatan. ID, periode, waktu dibuat, dan status cetak kartu tidak bisa dikirim aplikasi.
grant insert (name, birth_date, address, mobile, parent_name, school, group_name, request_id),
  update (name, birth_date, address, mobile, parent_name, school, group_name, card_delivered)
  on public.kids to authenticated;
create policy kids_insert on public.kids for insert to authenticated with check ((select private.is_staff()));
create policy kids_update on public.kids for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

grant insert (name, service_date, start_time), update (name, service_date, start_time) on public.services to authenticated;
create policy services_insert on public.services for insert to authenticated with check ((select private.is_staff()));
create policy services_update on public.services for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- AK-5
grant delete on public.kids, public.services to authenticated;
create policy kids_delete on public.kids for delete to authenticated using ((select private.is_superadmin()));
create policy services_delete on public.services for delete to authenticated using ((select private.is_superadmin()));

-- AK-7 dan PB-1: semua petugas membaca data pembina dan jadwal, hanya superadmin yang mengubah.
grant select on public.helpers, public.helper_leaves, public.roster_blocks, public.roster_rows, public.roster_days, public.roster_entries to authenticated;
create policy helpers_read on public.helpers for select to authenticated using ((select private.is_staff()));
create policy helper_leaves_read on public.helper_leaves for select to authenticated using ((select private.is_staff()));
create policy roster_blocks_read on public.roster_blocks for select to authenticated using ((select private.is_staff()));
create policy roster_rows_read on public.roster_rows for select to authenticated using ((select private.is_staff()));
create policy roster_days_read on public.roster_days for select to authenticated using ((select private.is_staff()));
-- JD-11: jadwal yang belum terbit hanya terlihat superadmin.
create policy roster_entries_read on public.roster_entries for select to authenticated using (
  (select private.is_superadmin()) or ((select private.is_staff())
    and date_trunc('month', day::timestamp)::date in (select month from public.roster_publications))
);
grant select (month, published_at) on public.roster_publications to authenticated;
create policy roster_publications_read on public.roster_publications for select to authenticated using ((select private.is_staff()));

grant insert (name, mobile, birth_date, duties, teams, active), update (name, mobile, birth_date, duties, teams, active), delete
  on public.helpers to authenticated;
create policy helpers_insert on public.helpers for insert to authenticated with check ((select private.is_superadmin()));
create policy helpers_update on public.helpers for update to authenticated
  using ((select private.is_superadmin())) with check ((select private.is_superadmin()));
create policy helpers_delete on public.helpers for delete to authenticated using ((select private.is_superadmin()));

grant select on public.audit_log to authenticated;
create policy audit_log_read on public.audit_log for select to authenticated using ((select private.is_superadmin()));

-- Absen, poin, dan periode hanya berubah lewat fungsi ini. Peran diperiksa di dalam fungsinya.
grant execute on function
  public.record_attendance(uuid, text, text, integer),
  public.cancel_attendance(uuid, text),
  public.adjust_points(text, text, text, integer),
  public.set_gemar(text, text, text),
  public.close_period(text),
  public.point_history(text, text),
  public.period_summary(text),
  public.app_context(),
  public.kid_list(text),
  public.kid_detail(text, text),
  public.kid_delete_preview(text),
  public.service_list(text),
  public.today_overview(),
  public.service_attendance(uuid),
  public.attended_elsewhere(uuid),
  public.changed_list(text, text, text),
  public.attendance_report(text, date, date, text[]),
  public.kid_days_report(text, date, date, text[]),
  public.points_report(text),
  public.follow_up(text),
  public.card_overview(),
  public.card_batch(uuid),
  public.kid_card(text),
  public.start_card_batch(integer),
  public.mark_batch_printed(uuid, integer),
  public.remove_from_batch(uuid, text),
  public.cancel_card_batch(uuid),
  public.report_card(text, text, date, text),
  public.cancel_card_report(text),
  public.card_payment_list(),
  public.merge_preview(text, text),
  public.merge_kids(text, text, integer, integer),
  public.roster_month(text),
  public.helper_detail(uuid),
  public.set_roster_cell(uuid, date, uuid[], text[]),
  public.copy_roster_day(date, date, uuid),
  public.save_roster_day(date, text, text, text, uuid[]),
  public.add_special_day(date, text),
  public.remove_special_day(date),
  public.save_roster_block(uuid, text, time, text, date, uuid),
  public.save_roster_row(uuid, uuid, text, text, text, text),
  public.move_roster_row(uuid, boolean),
  public.remove_roster_row(uuid),
  public.remove_roster_block(uuid),
  public.my_account(),
  public.register_account(text, text, date, text),
  public.finish_welcome(),
  public.account_list(),
  public.approve_account(uuid, public.app_role, uuid, text),
  public.change_account(uuid, public.app_role, uuid),
  public.set_account_open(uuid, boolean),
  public.my_roster(),
  public.roster_news(text),
  public.publish_roster(text),
  public.push_settings(text),
  public.save_push_device(text, text, text, boolean, text),
  public.remove_push_device(text),
  public.save_notice_choices(boolean, boolean, boolean),
  public.send_sample_notice(text),
  public.my_flock(),
  public.flock_overview(),
  public.helper_flock(uuid),
  public.shepherd_list(),
  public.shepherd_history(text),
  public.change_flock(uuid, text[], text[])
  to authenticated;
grant execute on function public.app_branch() to anon, authenticated;
-- Hanya pengirim notifikasi (Edge Function) yang memakai kunci service_role.
grant execute on function public.take_notices(), public.finish_notices(bigint[], uuid[]) to service_role;
