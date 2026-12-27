import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { strFromU8, unzipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, startServer, type TestServer } from '../test/app'

const isArcadia = branch.id === 'arcadia'
const NOW = isArcadia ? '2026-27' : '2026'
const BEFORE = isArcadia ? '2025-26' : '2025'
let server: TestServer
beforeEach(async () => {
  server = await startServer()
})

const read = (blob: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.readAsArrayBuffer(blob)
  })
const region = (name: string) => screen.findByRole('region', { name })
const numbers = async () => Object.fromEntries(
  (await screen.findAllByRole('term')).map((term) => [term.textContent, term.nextElementSibling!.textContent]),
)
const bars = (section: HTMLElement) => within(section).getAllByRole('listitem').map((item) => item.textContent)

describe('Laporan', () => {
  it('LP-1 dan LP-2 angkanya sama dengan isi database, tanpa tanggal yang absennya masih dibuka', async () => {
    await server.openAs('pembina', '/laporan')
    const [expected] = await server.query<{ kids: number; services: number; average: string; fresh: number }>(`
      with s as (select * from public.services where scope = $1 and service_date < '2026-12-27'),
        d as (select s.service_date, count(distinct a.kid_id) as n from s left join public.attendance a on a.service_id = s.id group by 1)
      select (select count(distinct a.kid_id)::int from public.attendance a join s on s.id = a.service_id) as kids,
        (select count(*)::int from s) as services, (select round(avg(n), 1)::float8 from d) as average,
        (select count(*)::int from public.kids where created_at >= '2026-10-01') as fresh`, [NOW])
    await region('Kehadiran')
    expect(await numbers()).toEqual({
      'Rata-rata anak hadir per hari kegiatan': String(expected!.average).replace('.', ','),
      'Anak yang pernah hadir': String(expected!.kids),
      'Kegiatan selesai': String(expected!.services),
      'Anak baru terdaftar': String(expected!.fresh),
    })
    expect(screen.getByText('Dihitung sampai 20 Desember 2026, setelah semua absen hari itu ditutup.')).toBeInTheDocument()
    expect(within(await region('Anak Hadir per Minggu')).getAllByRole('row')).toHaveLength(13)
    expect(bars(await region('Anak Baru per Bulan'))).toEqual(['2OktOktober', '2NovNovember', '2DesDesember'])
  })
  it('memilih bulan mengubah kehadiran, sedangkan jumlah anak terdaftar tetap', async () => {
    const user = await server.openAs('pembina', '/laporan')
    const about = (await region('Anak Terdaftar')).textContent
    await user.click(await screen.findByRole('button', { name: isArcadia ? 'November 2026' : 'November' }))
    await waitFor(async () => expect((await numbers())['Kegiatan selesai']).toBe('5'))
    expect(screen.queryByRole('region', { name: 'Anak Baru per Bulan' })).not.toBeInTheDocument()
    expect((await region('Anak Terdaftar')).textContent).toBe(about)
    // Bulan itu tidak ada di periode lain, jadi pilihannya kembali ke semua bulan.
    await choose(user, isArcadia ? 'Pilih periode' : 'Pilih tahun', BEFORE)
    await waitFor(async () => expect((await numbers())['Kegiatan selesai']).toBe('2'))
  })
  it('grafik mingguan bisa dibaca dengan keyboard', async () => {
    await server.openAs('pembina', '/laporan')
    const chart = await screen.findByRole('group', { name: 'Anak Hadir per Minggu' })
    const rows = within(await region('Anak Hadir per Minggu')).getAllByRole('row').map((row) => within(row).queryAllByRole('cell').map((cell) => cell.textContent))
    fireEvent.focus(chart)
    expect(chart).toHaveTextContent(`${rows.at(-1)![1]} anak${rows.at(-1)![0]}`)
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(chart).toHaveTextContent(`${rows.at(-2)![1]} anak${rows.at(-2)![0]}`)
  })
  it('sebaran anak mengikuti cabang dan membuka daftar anaknya', async () => {
    const user = await server.openAs('pembina', '/laporan')
    const about = await region('Anak Terdaftar')
    expect(within(about).getAllByRole('heading', { level: 3 }).map((item) => item.textContent)).toEqual(['Umur Anak', isArcadia ? 'Grup' : 'Status Kartu'])
    await waitFor(() => expect(screen.queryAllByRole('region', { name: /^Poin Periode/ })).toHaveLength(isArcadia ? 1 : 0))
    const link = within(about).getByRole('link', { name: isArcadia ? /^Belum punya grup/ : /^Belum diambil/ })
    const count = /\d+$/.exec(link.textContent!)![0]
    await user.click(link)
    expect(await screen.findByText(`${count} dari 20 anak`)).toBeInTheDocument()
  })
  it.runIf(isArcadia)('poin per kategori jumlahnya sama dengan total', async () => {
    await server.openAs('pembina', '/laporan')
    const part = await region(`Poin Periode ${NOW}`)
    const [{ total }] = (await server.query<{ total: number }>('select sum(total)::int as total from public.kid_points where period = $1', [NOW])) as [{ total: number }]
    const shown = bars(within(part).getByRole('region', { name: 'Poin per Kategori' })).map((row) => Number(/[\d.]+$/.exec(row!)![0].replace('.', '')))
    expect(shown.reduce((a, b) => a + b)).toBe(total)
    expect(part).toHaveTextContent(`Total ${total.toLocaleString('id-ID')} poin`)
  })
  it('periode tanpa kegiatan yang selesai tidak menampilkan grafik kosong', async () => {
    await server.query('delete from public.services where scope = $1', [NOW])
    await server.openAs('pembina', '/laporan')
    expect(await heading(isArcadia ? 'Belum ada kegiatan yang selesai di periode 2026-27' : 'Belum ada kegiatan yang selesai di tahun 2026')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Anak Hadir per Minggu' })).not.toBeInTheDocument()
    expect(await region('Umur Anak')).toBeInTheDocument()
  })

  describe('unduhan', () => {
    const saved: { name: string; blob: Blob }[] = []
    beforeEach(() => {
      saved.length = 0
      let latest: Blob
      URL.createObjectURL = (blob) => ((latest = blob as Blob), 'blob:tes')
      URL.revokeObjectURL = () => {}
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        saved.push({ name: this.download, blob: latest })
      })
    })
    const openSheet = async () => {
      const user = await server.openAs('pembina', '/laporan')
      const button = await screen.findByRole('button', { name: 'Unduh Laporan' })
      await waitFor(() => expect(button).toBeEnabled())
      await user.click(button)
      return user
    }
    const download = async (kind: 'PDF' | 'Excel') => {
      const user = await openSheet()
      await user.click(screen.getByRole('button', { name: `Unduh ${kind}` }))
      await waitFor(() => expect(saved).toHaveLength(1))
      return { ...saved[0]!, bytes: await read(saved[0]!.blob) }
    }
    it('LP-1 PDF berisi angka yang sama dengan layar dan tanpa nama anak', async () => {
      const { name, bytes } = await download('PDF')
      expect(name).toBe(`Laporan BKR ${branch.name} ${NOW}.pdf`)
      const content = new TextDecoder('latin1').decode(bytes)
      expect(content.slice(0, 5)).toBe('%PDF-')
      for (const [label, value] of Object.entries(await numbers())) {
        expect(content).toContain(`(${value})`)
        expect(content).toContain(label!.split(' ')[0])
      }
      for (const title of screen.getAllByRole('heading', { level: 3 })) expect(content).toContain(`(${title.textContent})`)
      expect(content).not.toContain('Wiryawan')
    })
    it('LP-3 Excel berisi setiap bagian laporan dan kehadiran per anak', async () => {
      const { name, bytes } = await download('Excel')
      expect(name).toBe(`Laporan BKR ${branch.name} ${NOW}.xlsx`)
      const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([path, data]) => [path, strFromU8(data)]))
      const sheets = [...files['xl/workbook.xml']!.matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((match) => match[1])
      expect(sheets).toEqual(['Ringkasan', ...screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent), 'Kehadiran Anak'])
      const everything = Object.values(files).join('')
      expect(everything).toContain('Abigail Wiryawan')
      expect(everything).not.toMatch(/0812000|Jl\. Contoh|Ratna/)
    })
    it('gagal mengambil data: alasannya tampil dan berkas tidak dibuat', async () => {
      const user = await openSheet()
      server.online = false
      await user.click(screen.getByRole('button', { name: 'Unduh Excel' }))
      expect(await screen.findByText('Tidak bisa tersambung. Periksa internet, lalu coba lagi.', {}, { timeout: 8000 })).toBeInTheDocument()
      expect(saved).toHaveLength(0)
    })
  })
})

describe('Menu laporan', () => {
  it.runIf(isArcadia)('alamat Follow Up di Arcadia kembali ke halaman utama', async () => {
    await server.openAs('pembina', '/follow-up')
    expect(await heading('Halo, Kak Aurel!')).toBeInTheDocument()
  })
})

describe.skipIf(isArcadia)('Follow Up', () => {
  const names = (section: HTMLElement) => within(section).getAllByRole('listitem').map((item) => /^(?:[A-Z]{1,2})(.*?)(?:\d+ (?:tahun|bulan)|Umur)/.exec(item.textContent!)![1])
  it('FU-1 tiga daftar dengan jumlahnya', async () => {
    const user = await server.openAs('pembina', '/follow-up')
    const never = await region('Belum Pernah Hadir')
    expect(names(never)).toEqual(['Theo Marcellino'])
    await user.click(screen.getByRole('button', { name: 'Hadir di Bawah 50% (1)' }))
    const rare = await region('Hadir di Bawah 50%')
    expect(names(rare)).toEqual(['Kezia Gunadi'])
    expect(rare).toHaveTextContent('Hadir 37,5% (3 dari 8 hari)')
    await user.click(screen.getByRole('button', { name: /^Kartu Belum Diambil/ }))
    const waiting = (await server.query<{ name: string }>('select name from public.kids where card_printed and not card_delivered order by name')).map((kid) => kid.name)
    expect(names(await region('Kartu Belum Diambil'))).toEqual(waiting)
  })
  it('nomor HP dibuka di WhatsApp tanpa mengirim data anak', async () => {
    await server.query(`update public.kids set mobile = '081234567890' where id = 'THEO-0001'`)
    await server.openAs('pembina', '/follow-up')
    const link = await screen.findByRole('link', { name: 'Buka WhatsApp untuk Theo Marcellino' })
    expect(link).toHaveAttribute('href', 'https://wa.me/6281234567890')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
  it.each([[null, 'Isi nomor HP'], ['02155123456', 'Perbaiki nomor HP']])('nomor HP %s: petugas diarahkan ke isiannya', async (mobile, label) => {
    await server.query(`update public.kids set mobile = $1 where id = 'THEO-0001'`, [mobile])
    await server.openAs('pembina', '/follow-up')
    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', '/anak/THEO-0001/ubah')
  })
  it('nomor HP dari Follow Up tidak tersimpan di HP', async () => {
    await server.openAs('pembina', '/follow-up?daftar=kartu')
    await region('Kartu Belum Diambil')
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/0812000/)
  })
  it('daftar yang kosong menyebut keadaannya', async () => {
    await server.query('update public.kids set card_delivered = card_printed')
    await server.openAs('pembina', '/follow-up?daftar=kartu')
    expect(await heading('Semua kartu sudah diambil')).toBeInTheDocument()
  })
})
