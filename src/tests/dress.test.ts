import { describe, expect, it } from 'vitest'
import { dressColors } from '../domain/dress'

describe('Warna baju dari dress code', () => {
  it('mengikuti urutan warna yang ditulis', () => {
    expect(dressColors('Merah putih')).toEqual(['#f25555', '#ffffff'])
    expect(dressColors('Putih dan Biru')).toEqual(['#ffffff', '#3f8cff'])
  })
  it('membedakan warna yang namanya mirip', () => {
    expect(dressColors('Merah muda')).toEqual(['#ff93c6'])
    expect(dressColors('Biru tua')).toEqual(['#2a3f8f'])
    expect(dressColors('Biru tua, celana biru')).toEqual(['#2a3f8f', '#3f8cff'])
  })
  it('Colorful memakai banyak warna, dan yang bukan nama warna kosong', () => {
    expect(dressColors('Colorful').length).toBeGreaterThan(4)
    expect(dressColors('Bebas rapi')).toEqual([])
    expect(dressColors('Seragam pengabuan')).toEqual([])
  })
})
