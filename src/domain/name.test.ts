import { describe, expect, it } from 'vitest'
import { nameCase, typingName } from './name'

const all = (kind: 'orang' | 'hal', pairs: Record<string, string>) => {
  for (const [typed, result] of Object.entries(pairs)) {
    expect(nameCase(typed, kind), typed).toBe(result)
    expect(nameCase(result, kind), `${result} dirapikan lagi`).toBe(result)
  }
}
describe('AN-17 Capital Case untuk isian nama', () => {
  it('nama orang', () =>
    all('orang', {
      '': '',
      'yemima contoh': 'Yemima Contoh',
      'YEMIMA CONTOH': 'Yemima Contoh',
      '  yemima   contoh ': 'Yemima Contoh',
      'YEMIMA contoh': 'Yemima Contoh',
      'yEMIMA contoh': 'Yemima Contoh',
      'anne-marie d’angelo': 'Anne-Marie D’Angelo',
      "o'brien ma'ruf": "O'Brien Ma'ruf",
      'a.b. contoh, m. yosua': 'A.B. Contoh, M. Yosua',
      'budi,siti': 'Budi,Siti',
      'McDonald contoh': 'McDonald Contoh',
      'TJ contoh': 'TJ Contoh',
      TJ: 'TJ',
      'LI WEI CONTOH': 'Li Wei Contoh',
      'yohanes contoh ii': 'Yohanes Contoh II',
      'élodie çelik': 'Élodie Çelik',
    }))
  it('nama kegiatan, tugas, dan sekolah', () =>
    all('hal', {
      'menara doa gabungan': 'Menara Doa Gabungan',
      'NATAL ANAK DAN REMAJA': 'Natal Anak dan Remaja',
      'untuk anak Dan remaja': 'Untuk Anak dan Remaja',
      'ibadah reguler iii': 'Ibadah Reguler III',
      'sd bpk contoh 5a': 'SD BPK Contoh 5a',
      'SDK CONTOH': 'SDK Contoh',
      'sekolah IPEKA contoh': 'Sekolah IPEKA Contoh',
      'wl 1': 'WL 1',
      SDH: 'SDH',
    }))
  it('selagi diketik hanya huruf pertama kata terakhir yang dibesarkan', () => {
    expect(typingName('y')).toBe('Y')
    expect(typingName('Yemima c')).toBe('Yemima C')
    expect(typingName('Yemima co')).toBe('Yemima co')
    expect(typingName("Ma'r")).toBe("Ma'r")
    expect(typingName('Kelas 5a')).toBe('Kelas 5a')
    expect(typingName('de Fretes')).toBe('de Fretes')
  })
})
