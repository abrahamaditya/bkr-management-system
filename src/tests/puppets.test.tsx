import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Felt, taskIcon } from '../components/Felt'
import { Puppet } from '../components/Puppet'
import { serviceLook } from '../components/serviceLook'
import { Avatar } from '../components/ui'
import { MENU } from '../config/menu'

const SERVICES = ['Ibadah Reguler I', 'Ibadah Reguler II', 'Ibadah Reguler III', 'Ibadah Reguler IV', 'Ibadah Reguler V', 'Ibadah Reguler VI', 'English Service II', 'Menara Doa', 'Kunjungan']
const image = (node: React.ReactElement) => render(node).container.querySelector('img')!

test('setiap jenis kegiatan punya boneka dan gerakan sendiri, membuka mata maupun tersenyum', () => {
  for (const mood of ['open', 'happy'] as const) {
    const images = SERVICES.map((name) => image(<Puppet {...serviceLook(name)} place="card" mood={mood} />))
    for (const { src } of images) expect(src).toMatch(mood === 'happy' ? /-happy\.webp$/ : /[a-z]\.webp$/)
    expect(new Set(images.map(({ src }) => src)).size).toBe(SERVICES.length)
    expect(new Set(images.map(({ className }) => className)).size).toBe(SERVICES.length)
  }
})

test('Ibadah Anak Pagi dan Sore memakai boneka yang berbeda', () => {
  expect(serviceLook('Ibadah Anak Pagi').puppet).not.toBe(serviceLook('Ibadah Anak Sore').puppet)
})

test('boneka di daftar panjang diam', () => {
  const look = serviceLook('Ibadah Reguler I')
  for (const place of ['row', 'tile', 'box', 'choice'] as const) expect(image(<Puppet {...look} place={place} />).className).toBe('')
  expect(image(<Puppet {...look} place="choice" mood="happy" />).className).not.toBe('')
})

test('setiap jenis tugas punya ikon flanel sendiri, dan yang lebih khusus menang', () => {
  const icons = (['Doper', 'Pendoa 1', 'Perlengkapan 1', 'Soundman', 'Media', 'Usher 2', 'WL 1', 'Singer', 'Pemusik', 'Kelas Kecil', 'Asisten Kelas Kecil 1', 'Pencatat Laporan, Dokumentasi'] as const).map(taskIcon)
  expect(icons).toEqual(['doper', 'pray', 'box', 'speaker', 'screen', 'wave', 'mic', 'note', 'keyboard', 'book', 'pencil', 'clipboard'])
  expect(taskIcon('Hitung Persembahan')).toBe('clipboard')
  expect(taskIcon('Dekorasi')).toBe('heart')
  for (const name of [...icons, 'heart', 'cake', 'house'] as const) expect(image(<Felt name={name} />).src).toMatch(new RegExp(`${name}\\.webp$`))
})

test('setiap menu punya ikon flanel sendiri', () => {
  const images = Object.values(MENU).map(({ felt }) => image(<Felt name={felt} />).src)
  for (const src of images) expect(src).toMatch(/\.webp$/)
  expect(new Set(images).size).toBe(images.length)
})

test('gambar anak adalah inisial namanya, dengan warna yang selalu sama', () => {
  const look = () => render(<Avatar id="KZTR-4821" name="Kenzo Tirta Wijaya" />).container
  expect(look()).toHaveTextContent('KT')
  expect(look().innerHTML).toBe(look().innerHTML)
  expect(look().querySelector('img')).toBeNull()
})
