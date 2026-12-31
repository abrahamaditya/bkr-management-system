import { beforeEach, describe, expect, it } from 'vitest'
import { arranged, moved, reportView, resetReportView, saveReportView } from './reportView'

const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
const ids = (order: string[]) => arranged(items, order).map((item) => item.id).join('')

describe('Susunan Rekap', () => {
  beforeEach(() => localStorage.clear())
  it('mengikuti urutan yang disimpan, dan bagian baru tetap di dekat tetangganya', () => {
    expect(ids([])).toBe('abcd')
    expect(ids(['d', 'c', 'b', 'a'])).toBe('dcba')
    expect(ids(['c', 'b', 'a'])).toBe('cdba')
    expect(ids(['b', 'c'])).toBe('abcd')
  })
  it('memindahkan satu bagian tanpa melupakan yang sedang tidak tampil', () => {
    expect(moved(['a', 'b', 'c'], 'c', -1, ['a', 'b', 'c', 'x'])).toEqual(['a', 'c', 'b', 'x'])
    expect(moved(['a', 'b'], 'a', 1, [])).toEqual(['b', 'a'])
  })
  it('isi yang rusak dianggap belum diatur, dan mengembalikan satu rekap tidak mengubah rekap lain', () => {
    localStorage.setItem('bkr-rekap', '{"order":7,"shapes":{"a":1,"b":"angka"}}')
    expect(reportView()).toEqual({ order: [], hidden: [], shapes: { b: 'angka' } })
    localStorage.setItem('bkr-rekap', '[')
    expect(reportView()).toEqual({ order: [], hidden: [], shapes: {} })
    saveReportView({ order: ['b', 'a', 'x'], hidden: ['a', 'x'], shapes: { a: 'garis', x: 'angka' } })
    resetReportView(['a', 'b'])
    expect(reportView()).toEqual({ order: ['x'], hidden: ['x'], shapes: { x: 'angka' } })
  })
})
