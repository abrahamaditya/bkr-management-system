/** Nama orang, atau nama hal seperti kegiatan, tugas, dan sekolah. */
export type NameKind = 'orang' | 'hal'

const SMALL = new Set('atau dalam dan dari dengan di ke pada per sampai tanpa untuk yang'.split(' '))
const SHORT_FORMS = new Set('BKR BPK GBI HUT KB KKR LCD PAUD PW RI SD SDK SDN SDS SLB SMA SMAK SMAN SMK SMKN SMP SMPK SMPN TK TKK VBS WL'.split(' '))
const NUMERAL = /^(II|III|IV|VI|VII|VIII|IX)$/
/** Huruf setelah angka tidak dihitung kata baru, jadi "5a" tetap "5a". */
const WORD = /(?<![\p{L}\p{M}\p{N}])\p{L}[\p{L}\p{M}'’]*/gu

/** AN-17: Capital Case untuk isian nama. */
export function nameCase(typed: string, kind: NameKind = 'orang'): string {
  const value = typed.trim().replace(/\s+/g, ' ')
  const count = value.match(WORD)?.length ?? 0
  const shouted = value === value.toUpperCase()
  let index = 0
  return value.replace(WORD, (word) => {
    const first = index++ === 0
    const upper = word.toUpperCase()
    const lower = word.toLowerCase()
    if (kind === 'hal' && SHORT_FORMS.has(upper)) return upper
    if (!first && NUMERAL.test(upper)) return upper
    if (kind === 'hal' && !first && SMALL.has(lower)) return lower
    // D'Angelo punya dua huruf besar, Ma'ruf hanya satu.
    const capital = (rest: string) => rest.replace(/^\p{L}(['’]\p{L})?/u, (start) => start.toUpperCase())
    if (capital(word) !== upper) return capital(word)
    // Semua hurufnya besar: bisa singkatan seperti "TJ" dan "IPEKA", bisa juga Caps Lock.
    const short = word.length <= (kind === 'hal' ? 3 : 2)
    const meant = shouted ? count === 1 && short : kind === 'hal' || short
    return meant ? upper : capital(lower)
  })
}

/** Huruf pertama setiap kata langsung menjadi besar selagi diketik. Sisanya dirapikan setelah isiannya selesai. */
export const typingName = (value: string) => value.replace(/(?<![\p{L}\p{M}\p{N}'’])\p{Ll}$/u, (letter) => letter.toUpperCase())
