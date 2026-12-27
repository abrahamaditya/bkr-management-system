// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { deliver } from '../functions/_shared/deliver.ts'
import { compose, type Notice } from '../functions/_shared/notice.ts'
import { createSigner, createVapidKeys, decodeBase64url, encodeBase64url, encrypt } from '../functions/_shared/webpush.ts'

const P256 = { name: 'ECDH', namedCurve: 'P-256' }
const keyPair = async (publicKey: string, privateKey: string): Promise<CryptoKeyPair> => {
  const point = decodeBase64url(publicKey)
  const jwk = { kty: 'EC', crv: 'P-256', x: encodeBase64url(point.slice(1, 33)), y: encodeBase64url(point.slice(33)) }
  return {
    publicKey: await crypto.subtle.importKey('raw', point, P256, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: privateKey }, P256, true, ['deriveBits']),
  }
}
const service = { name: 'Ibadah Reguler II', time: '09:30', prayer: '09:00', tasks: [{ name: 'WL 1', note: null }, { name: 'Doper', note: null }] }
const device = (id: string, host = 'fcm.googleapis.com') => ({
  id, endpoint: `https://${host}/fcm/send/${id}`, silent: false,
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
})
const notice = (rest: Pick<Notice, 'kind' | 'data'>, id = 1) => ({ id, key: 'k', expires_at: '2027-01-03T02:05:00Z', devices: [device('a')], ...rest }) as Notice

describe('enkripsi dan tanda pengirim', () => {
  it('hasilnya sama persis dengan contoh di RFC 8291', async () => {
    const sealed = await encrypt('When I grow up, I want to be a watermelon', device('a'), {
      keys: await keyPair('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'),
      salt: decodeBase64url('DGv6ra1nlYgDCS1FRnbzlw'),
    })
    expect(encodeBase64url(sealed)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    )
  })
  it('tanda tangannya cocok dengan kunci publik dan berlaku untuk satu layanan push', async () => {
    const keys = await createVapidKeys()
    const header = await createSigner(keys, 'mailto:a@contoh.test')('https://web.push.apple.com/abc')
    const [, token, publicKey] = /^vapid t=(.+), k=(.+)$/.exec(header)!
    const [head, body, signature] = token!.split('.') as [string, string, string]
    const verifier = await crypto.subtle.importKey('raw', decodeBase64url(publicKey!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, decodeBase64url(signature), new TextEncoder().encode(`${head}.${body}`))).toBe(true)
    const claims = JSON.parse(new TextDecoder().decode(decodeBase64url(body))) as { aud: string; exp: number; sub: string }
    expect(claims).toMatchObject({ aud: 'https://web.push.apple.com', sub: 'mailto:a@contoh.test' })
    // Layanan push menolak tanda yang berlaku lebih dari 24 jam.
    expect(claims.exp - Date.now() / 1000).toBeLessThan(24 * 60 * 60)
  })
})

describe('isi notifikasi', () => {
  it('NT-1 jadwal terbit menyebutkan tanggal kakak bertugas', () => {
    expect(compose(notice({ kind: 'jadwal', data: { month: '2027-01', new: true, days: ['2027-01-03', '2027-01-10', '2027-01-24'] } }))).toEqual({
      title: 'Jadwal Januari 2027 sudah terbit', body: 'Kakak bertugas tanggal 3, 10, dan 24 Januari.', url: '/jadwal-saya', tag: 'jadwal k',
    })
  })
  it('NT-1 jadwal berubah, termasuk kalau semua tugasnya dicabut', () => {
    expect(compose(notice({ kind: 'jadwal', data: { month: '2027-01', new: false, days: ['2027-01-03', '2027-01-10'] } }))).toMatchObject({
      title: 'Jadwal Januari 2027 berubah', body: 'Tugas Kakak sekarang tanggal 3 dan 10 Januari.',
    })
    expect(compose(notice({ kind: 'jadwal', data: { month: '2027-01', new: false, days: [] } })).body).toBe('Kakak tidak jadi bertugas di bulan ini.')
  })
  it('NT-2 sehari sebelumnya menyebutkan semua ibadah dan tugasnya', () => {
    const later = { name: 'Ibadah Reguler IV', time: '13:30', prayer: '13:00', tasks: [{ name: 'Pemusik', note: null }] }
    expect(compose(notice({ kind: 'besok', data: { day: '2027-01-03', services: [service, later], dress_code: 'Putih' } }))).toMatchObject({
      title: 'Besok Kakak bertugas, Minggu, 3 Januari',
      body: '09.30 Ibadah Reguler II: WL 1 dan Doper\n13.30 Ibadah Reguler IV: Pemusik\nDress code: Putih',
    })
  })
  it('NT-3 doa persiapan menyebutkan jamnya, ibadahnya, dan tugasnya', () => {
    expect(compose(notice({ kind: 'doa', data: { day: '2027-01-03', service } }))).toMatchObject({
      title: 'Doa persiapan pukul 09.00', body: 'Untuk Ibadah Reguler II pukul 09.30. Tugas Kakak: WL 1 dan Doper.',
    })
  })
})

describe('NT-7 pengiriman', () => {
  async function run(notices: Notice[], answer: (url: string) => number | 'putus') {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const finished: Record<string, unknown>[] = []
    const requests: Request[] = []
    const count = await deliver({
      keys: await createVapidKeys(), subject: 'mailto:a@contoh.test', now: Date.parse('2027-01-03T01:55:00Z'),
      rpc: async (name, args) => (name === 'take_notices' ? notices : void finished.push(args!)),
      fetch: async (input, init) => {
        const request = new Request(input, init)
        requests.push(request)
        const status = answer(request.url)
        if (status === 'putus') throw new TypeError('fetch failed')
        return new Response(null, { status })
      },
    })
    return { count, finished, requests }
  }
  const prayer = (id: number, ...hosts: string[]) => ({ ...notice({ kind: 'doa', data: { day: '2027-01-03', service } }, id), devices: hosts.map((host) => device(host)) }) as Notice

  it('yang terkirim ditandai selesai, dan isinya tidak bisa dibaca layanan push', async () => {
    const { count, finished, requests } = await run([prayer(7, 'a', 'b')], () => 201)
    expect(count).toEqual({ sent: 2, gone: 0, retry: 0 })
    expect(finished).toEqual([{ p_done: [7], p_gone: [] }])
    expect(Object.fromEntries(requests[0]!.headers)).toMatchObject({ ttl: '600', urgency: 'high', 'content-encoding': 'aes128gcm' })
    expect(await requests[0]!.text()).not.toContain('Doa persiapan')
  })
  it.each([404, 410])('HP yang menjawab %i dihapus dan tidak dicoba lagi', async (status) => {
    const { finished } = await run([prayer(7, 'a', 'b')], (url) => (url.endsWith('/a') ? status : 201))
    expect(finished).toEqual([{ p_done: [7], p_gone: ['a'] }])
  })
  it.each([429, 500, 'putus'] as const)('gagal karena %s dicoba lagi nanti, tanpa menahan yang lain', async (status) => {
    const { finished } = await run([prayer(7, 'a'), prayer(8, 'b')], (url) => (url.endsWith('/a') ? status : 201))
    expect(finished).toEqual([{ p_done: [8], p_gone: [] }])
  })
  it('tidak menghubungi siapa pun kalau tidak ada yang siap dikirim', async () => {
    const { finished, requests } = await run([], () => 201)
    expect([finished, requests]).toEqual([[], []])
  })
})
