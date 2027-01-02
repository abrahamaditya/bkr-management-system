// Mengisi database yang masih kosong, lalu mencocokkannya dengan data aplikasi lama. Transaksinya diatur pemanggil.
import { clean, gemarOf, pairOf, type NewData, type PointColumn, type Value } from './convert.ts'
import { parentsOf } from './parents.ts'
import type { OldData, OldHelper } from './read.ts'

export interface Database {
  query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>
}

export async function load(db: Database, old: OldData, data: NewData) {
  const { rows } = await db.query<{ branch: string | null; kids: boolean; services: boolean; active: string | null }>(
    `select private.branch() as branch, exists (select 1 from public.kids) as kids, exists (select 1 from public.services) as services, private.active_period() as active`,
  )
  const now = rows[0]!
  if (now.branch !== old.branch) throw new Error(`Database ini milik cabang "${now.branch}", datanya milik "${old.branch}"`)
  if (now.kids || now.services) throw new Error('Database ini sudah berisi anak atau kegiatan. Data lama hanya boleh masuk ke database kosong.')
  const periods = old.periods?.all ?? [null]
  if (now.active !== periods[0]) throw new Error(`Periode aktif di database "${now.active}", seharusnya "${periods[0]}"`)

  const insert = (table: string, columns: Record<string, string>, items: object[]) =>
    db.query(
      `insert into public.${table} (${Object.keys(columns).join(', ')})
       select ${Object.keys(columns).join(', ')} from jsonb_to_recordset($1::jsonb) as r(${Object.entries(columns).map(([name, type]) => `${name} ${type}`).join(', ')})`,
      [JSON.stringify(items)],
    )
  await insert('kids', {
    id: 'text', name: 'text', birth_date: 'date', address: 'text', mobile: 'text', father_name: 'text', mother_name: 'text', guardian_name: 'text', school: 'text', group_name: 'text',
    card_printed: 'boolean', card_delivered: 'boolean', created_at: 'timestamptz',
  }, data.kids)
  // KG-4 memberi periode aktif ke setiap kegiatan baru, jadi periodenya diisi dan ditutup berurutan.
  for (const [i, period] of periods.entries()) {
    if (i > 0) {
      await db.query('update public.periods set is_active = false, closed_at = $1 where is_active', [closing(old)])
      await db.query('insert into public.periods (name, is_active, opened_at) values ($1, true, $2)', [period, closing(old)])
    }
    await insert('services', { legacy_id: 'text', name: 'text', service_date: 'date', start_time: 'time', attendance_incomplete: 'boolean' }, data.services.filter((service) => service.period === period))
  }
  await db.query(
    `insert into public.attendance (service_id, kid_id, method, attended_at)
     select s.id, r.kid_id, r.method, r.attended_at
     from jsonb_to_recordset($1::jsonb) as r(legacy_id text, kid_id text, method text, attended_at timestamptz)
     join public.services s on s.legacy_id = r.legacy_id`,
    [JSON.stringify(data.attendance)],
  )
  const mergedServices = data.services.filter((service) => service.merged_into_legacy)
  if (mergedServices.length > 0) {
    await db.query(
      `update public.services s set merged_into = t.id
       from jsonb_to_recordset($1::jsonb) as r(legacy_id text, into_legacy_id text)
       join public.services t on t.legacy_id = r.into_legacy_id
       where s.legacy_id = r.legacy_id`,
      [JSON.stringify(mergedServices.map((service) => ({ legacy_id: service.legacy_id, into_legacy_id: service.merged_into_legacy })))],
    )
  }
  await insert('kid_points', {
    kid_id: 'text', period: 'text', kehadiran: 'int', menara_doa: 'int', hafalan: 'int', jiwa_baru: 'int', aktivitas: 'int', gemar: 'text',
  }, data.points)
  // KR-3 dan KR-9. Petugas dan jamnya tidak tercatat, jadi catatannya tanpa nama. Uang cetak ulang tidak ikut karena tanggal dan cara bayarnya tidak ada.
  await insert('card_batches', { number: 'int', created_at: 'timestamptz', printed_at: 'timestamptz' }, data.batches.map((batch) => ({ ...batch, created_at: batch.printed_at })))
  await db.query(
    `with prints as (
       select b.id, b.number, b.printed_at, r.kid_id, r.reason, r.again, r.old_kid_id
       from jsonb_to_recordset($1::jsonb) as r(number int, kid_id text, reason text, again boolean, old_kid_id text) join public.card_batches b on b.number = r.number
     ), saved as (insert into public.card_prints (batch_id, kid_id, reason) select id, kid_id, reason from prints where old_kid_id is null)
     insert into public.card_events (kid_id, at, actor, kind, batch_number, old_kid_id)
     select kid_id, printed_at, null, case when again then 'dicetak_ulang' else 'dicetak' end, number, old_kid_id from prints order by number, kid_id, old_kid_id nulls first`,
    [JSON.stringify(data.prints)],
  )
  // Sama dengan catatan merge_kids. ID yang digabung ikut tercatat supaya tidak dipakai anak lain (AN-7).
  await db.query(
    `insert into public.audit_log (action, subject, detail)
     select x.action, x.subject, x.detail from jsonb_to_recordset($1::jsonb) as r(keep text, remove text, name text, moved int, duplicate int)
     cross join lateral (values
       ('anak_digabung', r.keep, jsonb_build_object('moved', r.moved, 'duplicate', r.duplicate, 'dihapus', r.remove, 'nama_dihapus', r.name)),
       ('anak_dihapus', r.remove, jsonb_build_object('nama', r.name))
     ) as x(action, subject, detail)`,
    [JSON.stringify(old.merged ?? [])],
  )
  await loadHelpers(db, old.helpers ?? [])
  // Sama dengan catatan saat anak dihapus di aplikasi.
  await db.query(
    `insert into public.audit_log (action, subject, detail)
     select 'anak_dihapus', r.id, jsonb_build_object('nama', r.name) from jsonb_to_recordset($1::jsonb) as r(id text, name text)`,
    [JSON.stringify((old.dropped ?? []).filter((item) => !item.kept))],
  )
  await db.query(`insert into public.audit_log (action, subject, detail) values ('data_dipindahkan', $1, $2::jsonb)`, [
    old.branch,
    JSON.stringify({ diekspor: old.exportedOn, anak: data.kids.length, kegiatan: data.services.length, absen: data.attendance.length, batch: data.batches.length }),
  ])
  // Tanpa statistik baru, Postgres masih mengira tabelnya kosong, dan daftar anak butuh beberapa detik.
  await db.query('analyze public.kids, public.services, public.attendance, public.kid_points')
}

/** PD-14. Pembina yang sudah ada, misalnya Super Admin pertama, hanya dilengkapi isiannya yang kosong. */
async function loadHelpers(db: Database, helpers: OldHelper[]) {
  const { rows } = await db.query<{ team: string }>('select distinct team from public.roster_blocks where team is not null and special_date is null and not removed')
  const teams = new Set(rows.map((row) => row.team))
  const unknown = helpers.flatMap((helper) => helper.teams ?? []).find((team) => !teams.has(team))
  if (unknown) throw new Error(`Pasukan "${unknown}" di pembina.json tidak ada di format jadwal`)
  const list = JSON.stringify(helpers.map(({ name, birthDate, teams = [], ...rest }) => ({ ...rest, name: clean(name), birth_date: birthDate, teams })))
  await db.query(
    `insert into public.helpers as h (name, nickname, birth_date, teams, standing)
     select name, nickname, birth_date, teams, standing from jsonb_to_recordset($1::jsonb) as r(name text, nickname text, birth_date date, teams text[], standing text)
     on conflict (lower(btrim(name))) do update set
       nickname = coalesce(h.nickname, excluded.nickname), birth_date = coalesce(h.birth_date, excluded.birth_date), teams = case when h.teams = '{}' then excluded.teams else h.teams end, standing = coalesce(h.standing, excluded.standing)`,
    [list],
  )
  await db.query(
    `insert into public.helper_faith as f (helper_id, kom, baptized, cool)
     select h.id, r.kom, r.baptized, r.cool from jsonb_to_recordset($1::jsonb) as r(name text, kom text, baptized boolean, cool text)
     join public.helpers h on lower(btrim(h.name)) = lower(r.name) where num_nonnulls(r.kom, r.baptized, r.cool) > 0
     on conflict (helper_id) do update set kom = coalesce(f.kom, excluded.kom), baptized = coalesce(f.baptized, excluded.baptized), cool = coalesce(f.cool, excluded.cool)`,
    [list],
  )
}

const closing = (old: OldData) => `${old.periods!.closedAt.replace(', ', ' ')}+07`

export interface Check {
  label: string
  old: number
  new: number
  /** Berapa anak atau kegiatan yang isinya tidak sama, walaupun jumlah totalnya bisa saja sama. */
  different: number
}

/** Menghitung ulang langsung dari data lama, tidak lewat convert, supaya salah konversi ikut ketahuan. */
export async function compare(db: Database, old: OldData): Promise<Check[]> {
  const kids = Object.entries(old.kids)
  const pairs = new Set(kids.flatMap(([id, kid]) => kid.attendance.map((item) => pairOf(item.serviceId, id))))
  for (const [id, service] of Object.entries(old.services)) for (const item of service.attendance) if (old.kids[item.kidId]) pairs.add(pairOf(id, item.kidId))
  for (const pair of pairs) if (!old.services[pair.split('|')[0]!]) pairs.delete(pair)

  const kidRows = new Map((await db.query<Record<string, Value | boolean>>('select *, birth_date::text as birth_date from public.kids')).rows.map((row) => [row.id as string, row]))
  const serviceRows = new Map(
    (await db.query<{ legacy_id: string; name: string; date: string; time: string; period: string | null }>(
      `select legacy_id, name, service_date::text as date, to_char(start_time, 'HH24:MI') as time, period from public.services`,
    )).rows.map((row) => [row.legacy_id, row]),
  )
  const attended = (await db.query<{ legacy_id: string; kid_id: string }>('select s.legacy_id, a.kid_id from public.attendance a join public.services s on s.id = a.service_id')).rows
  const newPairs = new Set(attended.map((row) => pairOf(row.legacy_id, row.kid_id)))

  const same = (id: string, column: string, value: string | null | undefined) => (kidRows.get(id)?.[column] ?? '') === clean(value)
  const profile = (column: string, value: (kid: OldData['kids'][string]) => string | null | undefined, label: string): Check => ({
    label,
    old: kids.filter(([, kid]) => clean(value(kid))).length,
    new: [...kidRows.values()].filter((row) => row[column]).length,
    different: kids.filter(([id, kid]) => !same(id, column, value(kid))).length,
  })
  const checks: Check[] = [
    { label: 'Anak', old: kids.length, new: kidRows.size, different: kids.filter(([id, kid]) => !same(id, 'name', kid.name)).length },
    {
      label: 'Kegiatan', old: Object.keys(old.services).length, new: serviceRows.size,
      different: Object.entries(old.services).filter(([id, item]) => {
        const row = serviceRows.get(id)
        return !row || row.name !== clean(item.name) || row.date !== item.date || row.time !== item.time.slice(0, 5) || (old.periods && row.period !== item.period)
      }).length,
    },
    { label: 'Absen, dobel dihitung satu', old: pairs.size, new: attended.length, different: pairs.size + newPairs.size - 2 * [...pairs].filter((pair) => newPairs.has(pair)).length },
    profile('birth_date', (kid) => kid.birthDate, 'Tanggal lahir terisi'),
    profile('mobile', (kid) => kid.mobile, 'Nomor HP terisi'),
    {
      label: 'Nama orang tua terisi',
      old: kids.filter(([, kid]) => clean(kid.parents)).length,
      new: [...kidRows.values()].filter((row) => row.parent_name).length,
      different: kids.filter(([id, kid]) => Object.entries(parentsOf(kid)).some(([column, name]) => !same(id, column, name))).length,
    },
    profile('address', (kid) => kid.address, 'Alamat terisi'),
    profile('school', (kid) => kid.school, 'Sekolah terisi'),
  ]
  if (old.helpers) {
    const { rows } = await db.query<{ name: string; nickname: string | null; birth: string | null; teams: string[]; standing: string | null; kom: string | null; baptized: boolean | null; cool: string | null }>(
      'select h.name, h.nickname, h.birth_date::text as birth, h.teams, h.standing, f.kom, f.baptized, f.cool from public.helpers h left join public.helper_faith f on f.helper_id = h.id',
    )
    const saved = new Map(rows.map((row) => [row.name.toLowerCase(), row]))
    checks.push({
      label: 'Pembina', old: old.helpers.length, new: rows.length,
      different: old.helpers.filter((helper) => {
        const row = saved.get(clean(helper.name).toLowerCase())
        return !row || row.birth !== (helper.birthDate ?? null) || row.teams.join() !== (helper.teams ?? []).join()
          || (['nickname', 'standing', 'kom', 'baptized', 'cool'] as const).some((key) => row[key] !== (helper[key] ?? null))
      }).length,
    })
  }
  if (!old.periods) {
    const flag = (label: string, column: string, value: (kid: OldData['kids'][string]) => boolean | undefined): Check => ({
      label,
      old: kids.filter(([, kid]) => value(kid) === true).length,
      new: [...kidRows.values()].filter((row) => row[column] === true).length,
      different: kids.filter(([id, kid]) => (value(kid) === true) !== kidRows.get(id)?.[column]).length,
    })
    checks.push(flag('Kartu sudah dicetak', 'card_printed', (kid) => kid.isPrinted), flag('Kartu sudah diambil', 'card_delivered', (kid) => kid.isDelivered))
    if (!old.batches) return checks
    const before = old.batches.flatMap((batch) => batch.kids.filter((kid) => !kid.was).map((kid) => `${batch.number} ${batch.printedOn} ${kid.id} ${kid.reason ?? ''}`))
    const after = new Set(
      (await db.query<{ r: string }>(
        `select b.number || ' ' || (b.printed_at at time zone 'Asia/Jakarta')::date || ' ' || p.kid_id || ' ' || coalesce(p.reason, '') as r
         from public.card_prints p join public.card_batches b on b.id = p.batch_id`,
      )).rows.map((row) => row.r),
    )
    checks.push({ label: 'Kartu di riwayat batch', old: before.length, new: after.size, different: before.filter((row) => !after.has(row)).length })
    const replaced = old.batches.flatMap((batch) => batch.kids.filter((kid) => kid.was).map((kid) => `${batch.number} ${kid.id} ${kid.was}`))
    if (replaced.length === 0) return checks
    const kept = new Set((await db.query<{ r: string }>(`select batch_number || ' ' || kid_id || ' ' || old_kid_id as r from public.card_events where old_kid_id is not null`)).rows.map((row) => row.r))
    return [...checks, { label: 'Kartu lama dari data dobel', old: replaced.length, new: kept.size, different: replaced.filter((row) => !kept.has(row)).length }]
  }

  checks.push(profile('group_name', (kid) => kid.groupClass, 'Grup terisi'))
  const pointRows = (await db.query<Record<PointColumn, number> & { kid_id: string; period: string; gemar: string | null; total: number }>('select * from public.kid_points')).rows
  for (const period of old.periods.all) {
    const before = kids.flatMap(([id, kid]) => (kid.points?.[period] ? [{ id, value: kid.points[period] }] : []))
    const after = new Map(pointRows.filter((row) => row.period === period).map((row) => [row.kid_id, row]))
    checks.push({
      label: `Total poin ${period}`,
      old: before.reduce((sum, { value }) => sum + (value.totalPoints ?? 0), 0),
      new: [...after.values()].reduce((sum, row) => sum + row.total, 0),
      different: before.filter(({ id, value }) => {
        const row = after.get(id)
        return !row || row.total !== (value.totalPoints ?? 0) || row.kehadiran !== (value.kehadiran ?? 0) || row.menara_doa !== (value.menaraDoa ?? 0)
          || row.hafalan !== (value.hafalan ?? 0) || row.jiwa_baru !== (value.jiwaBaru ?? 0) || row.aktivitas !== (value.aktivitas ?? 0) || row.gemar !== gemarOf(value)
      }).length + [...after.keys()].filter((id) => !old.kids[id]?.points?.[period]).length,
    })
  }
  return checks
}
