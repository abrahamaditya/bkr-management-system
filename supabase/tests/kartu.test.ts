// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type TestDatabase, type Who } from './harness'

const branch = __BRANCH__

let t: TestDatabase
beforeAll(async () => {
  t = await openDatabase(branch)
}, 60_000)
beforeEach(() => t.db.exec('truncate public.kids, public.services, public.card_batches, public.audit_log cascade'))

const call = async <T>(fn: string, args: unknown[] = [], who: Who = 'pembina') =>
  (await t.one<{ r: T }>(who, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args)).r
const refused = (work: Promise<unknown>, message: string | RegExp) => expect(work).rejects.toThrow(message)

interface Overview {
  next_number: number
  waiting: { id: string; name: string; days: number; ready: boolean; reason: string | null; paid_on: string | null; paid_with: string | null }[]
  batches: { id: string; number: number; printed_at: string | null; kids: number; undelivered: number }[]
}
interface Batch {
  number: number
  printed_at: string | null
  kids: { id: string; name: string; reason: string | null; delivered: boolean; replaced_by: number | null }[]
}
interface History {
  kind: string
  batch_number: number | null
  fee: number | null
  paid_on: string | null
  paid_with: string | null
  actor_role: string
  old_kid_id: string | null
}
const overview = (who: Who = 'pembina') => call<Overview>('card_overview', [], who)
const batch = (id: string) => call<Batch>('card_batch', [id])
const queue = async () => (await overview()).waiting.filter((kid) => kid.ready).map((kid) => [kid.name, kid.reason])
const status = (id: string) => t.one('pembina', 'select card_printed, card_delivered from public.kids where id = $1', [id])
const deliver = (id: string, on = true) => t.as('pembina', 'update public.kids set card_delivered = $2 where id = $1', [id, on])
const history = async (id: string) => (await call<{ history: History[] }>('kid_card', [id])).history
const kinds = async (id: string) => (await history(id)).map((event) => event.kind).reverse()
const day = async (sql: string) => (await t.db.query<{ d: string }>(`select (${sql})::date::text as d`)).rows[0]!.d
const today = () => day('private.today()')
interface Payment { name: string | null; kid_id: string | null; batch: { number: number; started: boolean; printed_at: string | null } | null }
const payments = (who: Who = 'pembina') => call<Payment[]>('card_payment_list', [], who)
const report = async (kid: string, reason = 'hilang', paid?: string, how = 'cash') => call('report_card', [kid, reason, paid ?? (await today()), how])

/** Mencatat hadir di tanggal tertentu. */
async function attend(kid: string, date: string, time = '09:00') {
  await t.db.query(
    `with s as (insert into public.services (name, service_date, start_time) values ('Kegiatan ' || substr(gen_random_uuid()::text, 1, 8), $2, $3) returning id)
     insert into public.attendance (service_id, kid_id, method) select id, $1, 'Manual' from s`,
    [kid, date, time],
  )
}
/** Anak baru yang hadir di beberapa hari berbeda, mulai dari kemarin ke belakang. */
async function comes(name: string, days: number) {
  const kid = await t.addKid(name)
  for (let i = 1; i <= days; i += 1) await attend(kid, await day(`private.today() - ${i * 7}`))
  return kid
}
const start = (kids: number, who: Who = 'pembina') => call<string>('start_card_batch', [kids], who)
/** Mencetak semua yang menunggu dan langsung menandainya selesai. */
async function print(kids: number) {
  const id = await start(kids)
  await call('mark_batch_printed', [id, kids])
  return id
}

describe.runIf(branch === 'arcadia')('Arcadia', () => {
  it('tidak memakai kartu sama sekali', async () => {
    const kid = await t.addKid('Andi')
    for (const work of [() => overview(), () => start(1), () => call('kid_card', [kid]), () => report(kid), () => payments()]) await refused(work(), 'kartu_tidak_tersedia')
  })
})

describe.runIf(branch === 'mdl')('Kartu', () => {
  it('KR-5 yang masuk batch berikutnya hanya anak tanpa kartu yang hadir minimal 4 kali', async () => {
    const [three, four, five] = [await comes('Tiga', 3), await comes('Empat', 4), await comes('Lima', 5)]
    await comes('Nol', 0)
    expect((await overview()).waiting.map((kid) => [kid.name, kid.days, kid.ready])).toEqual([['Lima', 5, true], ['Empat', 4, true], ['Tiga', 3, false], ['Nol', 0, false]])

    const id = await start(2)
    expect((await batch(id)).kids.map((kid) => kid.name)).toEqual(['Empat', 'Lima'])
    await call('mark_batch_printed', [id, 2])
    expect((await overview()).waiting.map((kid) => kid.name)).toEqual(['Tiga', 'Nol'])
    expect([await status(three), await status(four), await status(five)].map((kid) => kid.card_printed)).toEqual([false, true, true])

    await attend(three, await today())
    expect(await queue()).toEqual([['Tiga', null]])
  })
  it('KR-10 dua kegiatan di hari yang sama dihitung sekali, dan hadir lebih dari 2 bulan lalu tidak dihitung', async () => {
    const twice = await comes('Dobel', 3)
    await attend(twice, await day('private.today() - 7'), '15:00')
    const edge = await comes('Pas', 3)
    await attend(edge, await day("private.today() - interval '2 months'"))
    const old = await comes('Lama', 3)
    await attend(old, await day("private.today() - interval '2 months' - interval '1 day'"))
    expect((await overview()).waiting.map((kid) => [kid.name, kid.days])).toEqual([['Pas', 4], ['Dobel', 3], ['Lama', 3]])
  })
  it('KR-3 dan KR-6 isi batch dikunci selama dicetak, dan batch berikutnya baru bisa dicetak setelah selesai', async () => {
    const [a, b] = [await comes('Andi', 4), await comes('Bela', 5)]
    const first = await start(2)
    expect(await batch(first)).toMatchObject({ number: 1, printed_at: null })
    expect(await status(a)).toEqual({ card_printed: false, card_delivered: false })

    await comes('Caca', 4)
    expect((await batch(first)).kids).toHaveLength(2)
    expect(await overview()).toMatchObject({ next_number: 2, waiting: [{ name: 'Caca', ready: true }] })
    await refused(start(1), 'batch_masih_dicetak')

    await call('mark_batch_printed', [first, 2])
    expect([await status(a), await status(b)]).toEqual([{ card_printed: true, card_delivered: false }, { card_printed: true, card_delivered: false }])
    await deliver(a)
    await start(1)
    expect((await overview()).batches).toMatchObject([
      { number: 2, printed_at: null, kids: 1, undelivered: 0 },
      { number: 1, printed_at: expect.any(String), kids: 2, undelivered: 1 },
    ])
    expect(await t.one('superadmin', "select actor_role, detail from public.audit_log where action = 'batch_dicetak'")).toEqual({
      actor_role: 'pembina', detail: { nomor: 1, kartu: 2 },
    })
  })
  it('KR-3 batch kosong ditolak, begitu juga kalau daftarnya berubah sejak dilihat', async () => {
    await comes('Tiga', 3)
    await refused(start(0), 'batch_kosong')
    await comes('Empat', 4)
    await refused(start(2), 'data_berubah')
    expect((await overview()).batches).toEqual([])
    await refused(t.db.exec("insert into public.card_batches (number) values (8), (9)"), 'card_batches_one_printing')
  })
  it('KR-6 anak bisa dikeluarkan dan batch bisa dibatalkan selama belum selesai dicetak', async () => {
    const [a] = [await comes('Andi', 4), await comes('Bela', 4)]
    const id = await start(2)
    await call('remove_from_batch', [id, a])
    await refused(call('mark_batch_printed', [id, 2]), 'data_berubah')
    expect(await queue()).toEqual([['Andi', null]])
    await call('cancel_card_batch', [id])
    expect((await queue()).length).toBe(2)
    expect(await call('card_batch', [id])).toBeNull()

    const printed = await print(2)
    for (const work of [call('cancel_card_batch', [printed]), call('remove_from_batch', [printed, a]), call('mark_batch_printed', [printed, 1])])
      await refused(work, 'batch_sudah_dicetak')
    await refused(call('cancel_card_batch', [id]), 'sudah_tidak_ada')
    expect(await kinds(a!)).toEqual(['dicetak'])
  })
  it('KR-4, KR-7, dan KR-9 kartu hilang masuk batch berikutnya dan riwayatnya lengkap', async () => {
    const kid = await comes('Andi', 4)
    await refused(report(kid), 'kartu_belum_dicetak')
    const old = await print(1)
    await deliver(kid)
    const yesterday = await day('private.today() - 1')
    await report(kid, 'hilang', yesterday, 'transfer')
    expect((await overview()).waiting).toMatchObject([{ name: 'Andi', ready: true, reason: 'hilang', paid_on: yesterday, paid_with: 'transfer' }])
    expect(await status(kid)).toEqual({ card_printed: true, card_delivered: true })

    const next = await start(1)
    expect(await call('kid_card', [kid])).toMatchObject({ fee: 20000, request: 'hilang', waiting: null, printing: { number: 2 }, last_batch: { number: 1 } })
    await refused(call('cancel_card_report', [kid]), 'kartu_sudah_masuk_batch')
    await call('mark_batch_printed', [next, 1])
    expect(await status(kid)).toEqual({ card_printed: true, card_delivered: false })
    expect(await call('kid_card', [kid])).toMatchObject({ request: null, printing: null, last_batch: { number: 2 } })
    expect((await batch(old)).kids).toMatchObject([{ reason: null, replaced_by: 2 }])
    expect((await batch(next)).kids).toMatchObject([{ reason: 'hilang', replaced_by: null }])
    await deliver(kid)

    expect((await history(kid)).reverse()).toMatchObject([
      { kind: 'dicetak', batch_number: 1, fee: null },
      { kind: 'diambil' },
      { kind: 'hilang', fee: 20000, paid_on: yesterday, paid_with: 'transfer', actor_role: 'pembina' },
      { kind: 'dicetak_ulang', batch_number: 2 },
      { kind: 'diambil' },
    ])
  })
  it('KR-7 dan KR-11 laporan wajib menyebut sebab, tanggal bayar, dan cara bayar', async () => {
    const kid = await comes('Andi', 4)
    await print(1)
    await refused(report(kid, 'bosan'), 'card_payments_reason_check')
    await refused(report(kid, 'rusak', undefined, 'utang'), 'card_payments_paid_with_check')
    for (const date of [null, await day('private.today() + 1'), '2020-01-01']) await refused(call('report_card', [kid, 'rusak', date, 'cash']), 'tanggal_bayar_salah')
    expect(await kinds(kid)).toEqual(['dicetak'])
    await report(kid, 'rusak')
    await refused(report(kid, 'hilang'), 'kartu_sudah_dilaporkan')
    expect(await kinds(kid)).toEqual(['dicetak', 'rusak'])
  })
  it('KR-11 laporan yang keliru bisa dibatalkan sebelum dicetak, dan tetap ada di riwayat', async () => {
    const kid = await comes('Andi', 4)
    await print(1)
    await report(kid)
    await call('cancel_card_report', [kid])
    await call('cancel_card_report', [kid])
    expect(await queue()).toEqual([])
    expect(await kinds(kid)).toEqual(['dicetak', 'hilang', 'laporan_dibatalkan'])
  })
  it('KR-12 kartu yang salah nama dicetak ulang gratis', async () => {
    const kid = await comes('Andi', 4)
    await refused(call('report_card', [kid, 'salah_nama', null, null]), 'kartu_belum_dicetak')
    await print(1)
    await deliver(kid)
    await call('report_card', [kid, 'salah_nama', null, null])
    await refused(report(kid, 'hilang'), 'kartu_sudah_dilaporkan')
    expect(await payments()).toEqual([])
    expect((await overview()).waiting).toMatchObject([{ name: 'Andi', ready: true, reason: 'salah_nama', paid_on: null, paid_with: null }])
    await call('cancel_card_report', [kid])
    expect(await queue()).toEqual([])

    await call('report_card', [kid, 'salah_nama', null, null])
    const next = await print(1)
    expect((await batch(next)).kids).toMatchObject([{ reason: 'salah_nama', delivered: false }])
    expect((await history(kid)).reverse()).toMatchObject([
      { kind: 'dicetak' }, { kind: 'diambil' }, { kind: 'salah_nama', fee: null, paid_on: null }, { kind: 'laporan_dibatalkan' },
      { kind: 'salah_nama', fee: null }, { kind: 'dicetak_ulang', batch_number: 2 },
    ])
  })
  it('KR-13 uang cetak ulang tercatat sekali, dan yang laporannya dibatalkan ditandai', async () => {
    const kid = await comes('Andi', 4)
    await print(1)
    await report(kid, 'hilang', await day('private.today() - 1'), 'transfer')
    await call('cancel_card_report', [kid])
    await report(kid, 'hilang', await today(), 'cash')
    await print(1)
    expect(await payments()).toMatchObject([
      { kid_id: kid, name: 'Andi', reason: 'hilang', fee: 20000, paid_on: await today(), paid_with: 'cash', actor_role: 'pembina', cancelled: false, batch: { number: 2, started: true } },
      { kid_id: kid, paid_on: await day('private.today() - 1'), paid_with: 'transfer', cancelled: true, batch: null },
    ])
    await refused(payments('stranger'), 'tidak_punya_akses')
    await refused(payments('anon'), 'permission denied')
  })
  it('KR-13 pembayaran mengikuti batch tempat kartu barunya dicetak', async () => {
    const [a, b] = [await comes('Andi', 4), await comes('Bela', 4)]
    await print(2)
    await report(a)
    await report(b)
    const batches = async () => Object.fromEntries((await payments()).map((payment) => [payment.name, payment.batch]))
    const waiting = (number: number) => ({ number, started: false, printed_at: null })
    expect(await batches()).toEqual({ Andi: waiting(2), Bela: waiting(2) })

    const cancelled = await start(2)
    expect(await batches()).toEqual({ Andi: { number: 2, started: true, printed_at: null }, Bela: { number: 2, started: true, printed_at: null } })
    await call('cancel_card_batch', [cancelled])
    expect(await batches()).toEqual({ Andi: waiting(2), Bela: waiting(2) })

    // Bela dikeluarkan, jadi uangnya ikut batch sesudahnya.
    const second = await start(2)
    await call('remove_from_batch', [second, b])
    expect(await batches()).toEqual({ Andi: { number: 2, started: true, printed_at: null }, Bela: waiting(3) })
    await call('mark_batch_printed', [second, 1])
    await print(1)
    expect(await batches()).toEqual({
      Andi: { number: 2, started: true, printed_at: expect.any(String) }, Bela: { number: 3, started: true, printed_at: expect.any(String) },
    })
    // Laporan berikutnya masuk batch baru, dan pembayaran lamanya tidak berpindah.
    await report(a)
    expect((await payments()).filter((payment) => payment.name === 'Andi').map((payment) => payment.batch?.number).sort()).toEqual([2, 4])
    await t.as('superadmin', 'delete from public.kids where id = $1', [a])
    expect((await payments()).filter((payment) => payment.kid_id === null).map((payment) => payment.batch?.number ?? null).sort()).toEqual([2, null])
  })
  it('KR-13 uang yang sudah diterima tetap terhitung setelah data anaknya digabung atau dihapus', async () => {
    const [keep, remove] = [await t.addKid('Andi'), await comes('Andi Dobel', 4)]
    await print(1)
    await report(remove)
    await call('merge_kids', [keep, remove, 4, 0], 'superadmin')
    expect(await payments()).toMatchObject([{ kid_id: keep, name: 'Andi', cancelled: false }])
    await t.as('superadmin', 'delete from public.kids where id = $1', [keep])
    expect(await payments()).toMatchObject([{ kid_id: null, name: null, fee: 20000, cancelled: false }])
  })
  it('KR-9 tanda sudah diambil yang dibatalkan juga tercatat', async () => {
    const kid = await comes('Andi', 4)
    await print(1)
    await deliver(kid)
    await deliver(kid)
    await deliver(kid, false)
    expect(await kinds(kid)).toEqual(['dicetak', 'diambil', 'batal_diambil'])
  })
  it('KR-9 riwayat kartu ikut pindah saat data dobel digabung', async () => {
    const [keep, remove] = [await t.addKid('Andi'), await comes('Andi Dobel', 4)]
    await print(1)
    await report(remove)
    await call('merge_kids', [keep, remove, 4, 0], 'superadmin')
    expect((await history(keep)).map((event) => [event.kind, event.old_kid_id])).toEqual([['hilang', remove], ['dicetak', remove]])
  })
  it('cetak ulang selalu di atas daftar', async () => {
    const again = await comes('Zefa', 4)
    await print(1)
    await report(again, 'rusak')
    await comes('Andi', 5)
    expect(await queue()).toEqual([['Zefa', 'rusak'], ['Andi', null]])
  })
  it('AK-3 pembina dan superadmin mengelola batch, orang tanpa akses tidak melihat apa pun', async () => {
    const kid = await comes('Andi', 4)
    await call('cancel_card_batch', [await start(1, 'superadmin')], 'superadmin')
    await refused(overview('stranger'), 'tidak_punya_akses')
    await refused(start(1, 'stranger'), 'tidak_punya_akses')
    await refused(overview('anon'), 'permission denied')
    await refused(t.as('pembina', 'update public.kids set card_printed = true where id = $1', [kid]), 'permission denied')
    for (const table of ['card_batches', 'card_prints', 'card_requests', 'card_payments', 'card_events']) await refused(t.as('superadmin', `select * from public.${table}`), 'permission denied')
  })
  it('AN-9 menghapus anak ikut menghapusnya dari batch', async () => {
    const [a] = [await comes('Andi', 4), await comes('Bela', 4)]
    const id = await start(2)
    await t.as('superadmin', 'delete from public.kids where id = $1', [a])
    expect((await batch(id)).kids.map((kid) => kid.name)).toEqual(['Bela'])
  })
})
