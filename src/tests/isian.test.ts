import { describe, expect, it } from 'vitest'
import { text } from '../text/id'

const sources = import.meta.glob<string>(['../**/*.tsx', '!../tests/**', '!../test/**'], { query: '?raw', import: 'default', eager: true })
/** Isian yang diketik. Centang, pilihan bulat, dan geseran tidak punya tempat untuk hint. */
const typed = Object.entries(sources).flatMap(([file, source]) =>
  [...source.matchAll(/<(?:input|textarea)\b[\s\S]*?\/>/g)].map(([tag]) => ({ file, tag })).filter(({ tag }) => !/type="(?:checkbox|radio|range)"/.test(tag)),
)

describe('Hint di isian', () => {
  it('setiap isian yang diketik punya hint', () => {
    expect(typed.length).toBeGreaterThan(8)
    // {...input}: hint-nya diwajibkan oleh tipe TextField dan NameInput.
    expect(typed.filter(({ tag }) => !tag.includes('placeholder=') && !tag.includes('{...input}')).map(({ file, tag }) => `${file}: ${tag.slice(0, 80)}`)).toEqual([])
  })
  it('hint contoh diawali "Contoh:", supaya tidak dikira sudah terisi', () => {
    const { nickname, typed: here, count, ...examples } = text.examples
    expect([nickname, here, count]).toEqual(['Nama panggilan', 'Ketik di sini', 'Jumlah'])
    expect(Object.values(examples).filter((example) => !example.startsWith('Contoh: '))).toEqual([])
  })
})
