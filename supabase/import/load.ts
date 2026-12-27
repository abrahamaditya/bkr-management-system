// Mengisi database yang masih kosong, lalu mencocokkannya dengan data aplikasi lama. Transaksinya diatur pemanggil.
import { clean, gemarOf, pairOf, type NewData, type PointColumn, type Value } from './convert.ts'
import type { OldData } from './read.ts'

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
    id: 'text', name: 'text', birth_date: 'date', address: 'text', mobile: 'text', parent_name: 'text', school: 'text', group_name: 'text',
    card_printed: 'boolean', card_delivered: 'boolean', created_at: 'timestamptz',
  }, data.kids)
  // KG-4 memberi periode aktif ke setiap kegiatan baru, jadi periodenya diisi dan ditutup berurutan.
  for (const [i, period] of periods.entries()) {
    if (i > 0) {
      await db.query('update public.periods set is_active = false, closed_at = $1 where is_active', [closing(old)])
      await db.query('insert into public.periods (name, is_active, opened_at) values ($1, true, $2)', [period, closing(old)])
    }
    await insert('services', { legacy_id: 'text', name: 'text', service_date: 'date', start_time: 'time' }, data.services.filter((service) => service.period === period))
  }
  await db.query(
    `insert into public.attendance (service_id, kid_id, method, attended_at)
     select s.id, r.kid_id, r.method, r.attended_at
     from jsonb_to_recordset($1::jsonb) as r(legacy_id text, kid_id text, method text, attended_at timestamptz)
     join public.services s on s.legacy_id = r.legacy_id`,
    [JSON.stringify(data.attendance)],
  )
  await insert('kid_points', {
    kid_id: 'text', period: 'text', kehadiran: 'int', menara_doa: 'int', hafalan: 'int', jiwa_baru: 'int', aktivitas: 'int', gemar: 'text',
  }, data.points)
  await db.query(`insert into public.audit_log (action, subject, detail) values ('data_dipindahkan', $1, $2::jsonb)`, [
    old.branch,
    JSON.stringify({ diekspor: old.exportedOn, anak: data.kids.length, kegiatan: data.services.length, absen: data.attendance.length }),
  ])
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
    profile('parent_name', (kid) => kid.parents, 'Nama orang tua terisi'),
    profile('address', (kid) => kid.address, 'Alamat terisi'),
    profile('school', (kid) => kid.school, 'Sekolah terisi'),
  ]
  if (!old.periods) {
    const flag = (label: string, column: string, value: (kid: OldData['kids'][string]) => boolean | undefined): Check => ({
      label,
      old: kids.filter(([, kid]) => value(kid) === true).length,
      new: [...kidRows.values()].filter((row) => row[column] === true).length,
      different: kids.filter(([id, kid]) => (value(kid) === true) !== kidRows.get(id)?.[column]).length,
    })
    return [...checks, flag('Kartu sudah dicetak', 'card_printed', (kid) => kid.isPrinted), flag('Kartu sudah diambil', 'card_delivered', (kid) => kid.isDelivered)]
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
