import { expect, it } from 'vitest'
import { choiceLook, filterLook } from '../components/ui'
import { nameCase } from '../domain/name'
import { text } from '../text/id'

const files = import.meta.glob<string>(['../**/*.tsx', '!./**'], { query: '?raw', import: 'default', eager: true })

// Kalau tab, pilihan, atau tanda ikut memakai warna ini, tombol utamanya tidak lagi menonjol.
it('warna penuh cabang hanya untuk tombol utama dan garis kemajuan', () => {
  const used = Object.entries(files).filter(([, code]) => /\b(bg|border)-primary-face\b/.test(code))
  expect(used.map(([path]) => path)).toEqual(['../auth/Onboarding.tsx'])
})

// Pilihan yang sewarna dengan kotak isi di bawahnya membuat keduanya tertukar.
it('pilihan, filter, dan pintasan selalu putih, warna pastel hanya untuk isi', () => {
  for (const look of [choiceLook, filterLook]) for (const active of [true, false]) expect(look(active)).toMatch(/\bbg-field\b(?!.*(?<!hover:)\bbg-)/)
  const colored: string[] = []
  let count = 0
  for (const [path, code] of Object.entries(files)) {
    // Baris anak yang sudah hadir hijau, tanggal di kalender ada di panelnya sendiri, dan ibadah di Jadwal Pelayanan sewarna dengan kartunya.
    if (/\/(picker|Attend|ServiceTile)\.tsx$/.test(path)) continue
    for (const { index } of code.matchAll(/<(?:button|Chip)\b(?=[^<]*?(?:aria-pressed|active)=)/g)) {
      count++
      if (/POPS|TINTS|bg-[\w-]+-soft/.test(code.slice(index, code.indexOf('</', index)))) colored.push(path)
    }
  }
  expect(count).toBeGreaterThan(15)
  expect(colored).toEqual([])
  expect(Object.keys(files).filter((path) => /<ServiceTile[^\n]* colored\b/.test(files[path]!))).toEqual(['../screens/Roster.tsx'])
  expect(files['../screens/Today.tsx']!.match(/SHORTCUTS\.map[\s\S]*?<\/ul>/)![0]).not.toMatch(/POPS|TINTS/)
})

// Batal yang berkotak terbaca sebagai pilihan.
it('Batal dan Tutup tidak memakai tombol berkotak', () => {
  const boxed = Object.entries(files).filter(([, code]) => /<Button[^\n]*>\{text\.(cancel|close|back)\}/.test(code))
  expect(boxed.map(([path]) => path)).toEqual([])
})

/** Isi setiap tombol: atribut dan yang tertulis di dalamnya. Pilihan dan baris data tidak ikut. */
function* buttons(code: string) {
  for (const { 0: open, 1: tag, index } of code.matchAll(/<(Button|Dismiss|button|summary|Link|a|AddLink|Confirm\w*)\b/g)) {
    let end = index + open.length
    for (let depth = 0; depth > 0 || code[end] !== '>' || code[end - 1] === '='; end++) depth += code[end] === '{' ? 1 : code[end] === '}' ? -1 : 0
    const attributes = code.slice(index + open.length, end)
    if (/aria-pressed|role=/.test(attributes) || (/^(Link|a)$/.test(tag!) && !/key|QUIET/.test(attributes))) continue
    const props = [...attributes.matchAll(/(?<!-)\b(?:action|label)=\{([^}]*)\}/g)].map((match) => match[1]).join(' ')
    yield { at: index, words: attributes.endsWith('/') ? props : `${props} ${code.slice(end + 1, code.indexOf(`</${tag}>`, end))}` }
  }
}

const find = (path: string) => path.split('.').slice(1).reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], text)
/** Bukan tulisan tombol: isi baris yang bisa ditekan. */
const ROWS = ['text.flock.unassigned', 'text.serviceReport.nobody', 'text.roster.serviceAt', 'text.roster.format.tasks', 'text.cards.printed', 'text.cards.printing', 'text.cards.payments.waiting', 'text.cards.payments.split']

it('tulisan di tombol memakai huruf besar di awal setiap kata', () => {
  const seen = new Map<string, string>()
  for (const code of Object.values(files)) {
    const names = [...code.matchAll(/const (\w+) = (text(?:\.\w+)+)\n/g)]
    for (const { at, words } of buttons(code)) {
      for (const [, root, rest] of words.matchAll(/\b(\w+)((?:\.\w+)+)/g)) {
        const start = root === 'text' ? root : (names.findLast((name) => name[1] === root && name.index < at) ?? names.find((name) => name[1] === root))?.[2]
        if (!start) continue
        const path = `${start}${rest}`
        const value = find(path)
        if (typeof value === 'string') seen.set(path, value)
        else if (typeof value === 'function') seen.set(path, String((value as (...args: unknown[]) => unknown)('2', '2')))
      }
    }
  }
  expect(seen.size).toBeGreaterThan(100)
  expect([...seen].filter(([path, value]) => !ROWS.includes(path) && nameCase(value, 'hal') !== value)).toEqual([])
})
