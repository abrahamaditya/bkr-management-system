// Web Push tanpa pustaka tambahan: isi dienkripsi untuk satu browser (RFC 8291) dan pengirimnya ditandatangani (RFC 8292).
// Hanya memakai WebCrypto, jadi jalan di Supabase Edge Functions maupun di Node untuk server dev dan tes.

type Bytes = Uint8Array<ArrayBuffer>
const utf8 = (value: string): Bytes => new TextEncoder().encode(value) as Bytes

export function encodeBase64url(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
export function decodeBase64url(value: string): Bytes {
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}
function join(...parts: Uint8Array[]): Bytes {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' }
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}
/** seed hanya untuk tes, supaya hasilnya bisa dibandingkan dengan contoh di RFC. */
export async function encrypt(message: string, { p256dh, auth }: Omit<PushTarget, 'endpoint'>, seed?: { keys: CryptoKeyPair; salt: Bytes }): Promise<Bytes> {
  const own = seed?.keys ?? (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']))
  const salt = seed?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const theirs = decodeBase64url(p256dh)
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', own.publicKey))
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, ECDH, false, []) }, own.privateKey, 256),
  )
  const secret = await hkdf(decodeBase64url(auth), shared, join(utf8('WebPush: info\0'), theirs, ours), 32)
  const key = await hkdf(salt, secret, utf8('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, secret, utf8('Content-Encoding: nonce\0'), 12)
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
    join(utf8(message), new Uint8Array([2])),
  )
  const recordSize = new Uint8Array(4)
  new DataView(recordSize.buffer).setUint32(0, 4096)
  return join(salt, recordSize, new Uint8Array([ours.length]), ours, new Uint8Array(sealed))
}

/** Kunci pengirim. Yang publik dipasang di aplikasi, yang privat hanya di pengirim. */
export interface VapidKeys {
  publicKey: string
  privateKey: string
}
export async function createVapidKeys(): Promise<VapidKeys> {
  const keys = await crypto.subtle.generateKey(ECDSA, true, ['sign'])
  const jwk = await crypto.subtle.exportKey('jwk', keys.privateKey)
  return { publicKey: encodeBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))), privateKey: jwk.d! }
}

const HOURS_12 = 12 * 60 * 60
/** Tanda tangannya dipakai ulang untuk semua browser yang memakai layanan push yang sama. */
export function createSigner({ publicKey, privateKey }: VapidKeys, subject: string) {
  const point = decodeBase64url(publicKey)
  const key = crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: encodeBase64url(point.slice(1, 33)), y: encodeBase64url(point.slice(33, 65)), d: privateKey },
    ECDSA, false, ['sign'],
  )
  const tokens = new Map<string, Promise<string>>()
  const sign = async (audience: string) => {
    const part = (value: unknown) => encodeBase64url(utf8(JSON.stringify(value)))
    const content = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: audience, exp: Math.floor(Date.now() / 1000) + HOURS_12, sub: subject })}`
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await key, utf8(content))
    return `${content}.${encodeBase64url(new Uint8Array(signature))}`
  }
  return async (endpoint: string) => {
    const audience = new URL(endpoint).origin
    if (!tokens.has(audience)) tokens.set(audience, sign(audience))
    return `vapid t=${await tokens.get(audience)!}, k=${publicKey}`
  }
}
