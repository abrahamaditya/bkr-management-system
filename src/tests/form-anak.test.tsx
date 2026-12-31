import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { branch } from '../config/current'
import { choose, heading, startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name })

describe('Form anak', () => {
  it('hanya berisi isian, dan bagian yang lengkap diberi centang', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await heading('Tambah Anak')
    const form = field('Nama Lengkap').form!
    const parts = () => within(form).getAllByRole('region').map((part) => `${part.getAttribute('aria-label')}${part.querySelector('.lucide-check') ? ' lengkap' : ''}`)
    expect(parts()).toEqual(['Data Anak', 'Orang Tua & Domisili'])
    await user.type(field('Nama Lengkap'), 'yemima contoh')
    await user.type(field('Tanggal'), '4')
    await choose(user, 'Bulan', 'Maret')
    await user.type(field('Tahun'), '2018')
    // Umurnya langsung terlihat, supaya tahun yang salah ketik ketahuan.
    expect(within(form).getByText('8 tahun')).toBeInTheDocument()

    if (branch.features.groups) {
      const joyful = within(screen.getByRole('group', { name: 'Grup' })).getByRole('button', { name: 'Joyful' })
      await user.click(joyful)
      expect(joyful).toHaveAttribute('aria-pressed', 'true')
    } else expect(screen.queryByRole('group', { name: 'Grup' })).toBeNull()

    await user.type(field('Mami'), 'ibu contoh')
    await user.type(field('Papi'), 'bapak contoh')
    await user.type(field('Nomor HP'), '081200000000')
    await user.type(within(screen.getByRole('region', { name: 'Orang Tua & Domisili' })).getByRole('textbox', { name: 'Alamat' }), 'Jalan Contoh 1')
    expect(parts()).toEqual(['Data Anak', 'Orang Tua & Domisili lengkap'])
    await user.type(within(screen.getByRole('region', { name: 'Data Anak' })).getByRole('textbox', { name: 'Nama Sekolah' }), 'sd contoh')
    expect(parts()).toEqual(['Data Anak lengkap', 'Orang Tua & Domisili lengkap'])

    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima Contoh')
    expect(await server.query("select birth_date::text, group_name, father_name, mother_name, guardian_name, mobile, school, address from public.kids where name = 'Yemima Contoh'")).toEqual([
      { birth_date: '2018-03-04', group_name: branch.features.groups ? 'Joyful' : null, father_name: 'Bapak Contoh', mother_name: 'Ibu Contoh', guardian_name: null, mobile: '081200000000', school: 'SD Contoh', address: 'Jalan Contoh 1' },
    ])
  })
  it('waktu disimpan, layar pindah ke isian pertama yang salah', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await heading('Tambah Anak')
    await user.type(field('Tahun'), '2018')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(field('Nama Lengkap')).toHaveFocus()
    expect(screen.getAllByText('Nama wajib diisi.')).toHaveLength(1)
    await user.type(field('Nama Lengkap'), 'yemima contoh')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    // Tahunnya sudah benar, jadi yang ditandai hanya tanggal dan bulannya.
    expect(field('Tanggal')).toHaveFocus()
    expect(field('Tahun')).not.toBeInvalid()
    expect(await server.query("select 1 from public.kids where name = 'Yemima Contoh'")).toEqual([])
  })
  it('nomor HP yang panjangnya tidak wajar diberi tahu, tetapi tetap bisa disimpan', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await heading('Tambah Anak')
    const warning = () => screen.queryByText('Nomor HP biasanya 10 sampai 13 angka.')
    await user.type(field('Nomor HP'), '08123')
    expect(warning()).toBeNull()
    await user.type(field('Nama Lengkap'), 'yemima contoh')
    expect(warning()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima Contoh')
  })
  it('keluar sebelum disimpan ditanyakan dulu, kecuali baru menulis nama', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await heading('Tambah Anak')
    const leave = () => user.click(screen.getByRole('button', { name: 'Kembali' }))
    await user.type(field('Nama Sekolah'), 'sd contoh')
    await leave()
    const question = () => screen.getByRole('dialog', { name: 'Keluar tanpa Menyimpan?' })
    await user.click(within(question()).getByRole('button', { name: 'Lanjut Mengisi' }))
    expect(field('Nama Sekolah')).toHaveValue('SD Contoh')
    await leave()
    await user.click(within(question()).getByRole('button', { name: 'Keluar' }))
    await heading('Daftar Anak')

    await user.click(screen.getByRole('link', { name: 'Tambah Anak' }))
    await heading('Tambah Anak')
    await user.type(field('Nama Lengkap'), 'yemima contoh')
    await leave()
    await heading('Daftar Anak')
  })
  it('AN-1 papi, mami, dan lainnya diisi dan ditampilkan terpisah, dan yang kosong tidak ditulis di profil', async () => {
    const kid = 'KZTR-4821'
    const names = async () => (await server.query('select father_name, mother_name, guardian_name, parent_name from public.kids where id = $1', [kid]))[0]
    const bio = async () => {
      const box = (await screen.findByRole('heading', { name: 'Data Diri' })).closest('section')!
      return within(box).getAllByRole('term').map((term) => `${term.textContent}: ${term.nextElementSibling!.textContent}`).filter((row) => /^(Papi|Mami|Lainnya|Orang Tua):/.test(row))
    }
    const user = await server.openAs('pembina', `/anak/${kid}`)
    await heading('Abigail Wiryawan')
    expect(await bio()).toEqual(['Papi: Hendra Wiryawan', 'Mami: Ratna Wiryawan', 'Lainnya: Oma Lestari'])
    await user.click(screen.getByRole('link', { name: 'Ubah' }))
    await heading('Ubah Data Anak')
    server.calls.length = 0
    await user.clear(field('Papi'))
    await user.clear(field('Lainnya'))
    await user.type(field('Lainnya'), 'tante rosa')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Abigail Wiryawan')
    await screen.findByText('Tante Rosa')
    expect(await bio()).toEqual(['Mami: Ratna Wiryawan', 'Lainnya: Tante Rosa'])
    // Mami tidak disentuh, jadi tidak ikut dikirim.
    expect(server.calls.find((call) => call.startsWith('PATCH'))).toMatch(/\{"father_name":null,"guardian_name":"Tante Rosa"\}$/)
    expect(await names()).toEqual({ father_name: null, mother_name: 'Ratna Wiryawan', guardian_name: 'Tante Rosa', parent_name: 'Ratna Wiryawan / Tante Rosa' })
    await server.query('update public.kids set mother_name = null, guardian_name = null where id = $1', [kid])
    server.open(`/anak/BNGK-2284`)
    await heading('Gracia Lesmana')
    server.open(`/anak/${kid}`)
    await heading('Abigail Wiryawan')
    await waitFor(async () => expect(await bio()).toEqual(['Orang Tua: Belum diisi']))
  })
  it('AN-18 anak baru bisa ditandai sekali datang, lalu diubah jadi anak tetap', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    const status = () => screen.getByRole('group', { name: 'Status' })
    const choice = (name: string) => within(status()).getByRole('button', { name })
    const saved = () => server.query("select one_time from public.kids where name = 'Yemima Contoh'")
    await heading('Tambah Anak')
    expect(choice('Anak tetap')).toHaveAttribute('aria-pressed', 'true')
    await user.type(field('Nama Lengkap'), 'yemima contoh')
    await user.click(choice('Sekali datang'))
    expect(choice('Anak tetap')).toHaveAttribute('aria-pressed', 'false')
    await user.type(field('Tanggal'), '4')
    await choose(user, 'Bulan', 'Maret')
    await user.type(field('Tahun'), '2018')
    // Data orang tua tetap boleh diisi.
    for (const name of ['Papi', 'Mami', 'Lainnya']) expect(field(name)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima Contoh')
    expect(await saved()).toEqual([{ one_time: true }])
    expect(screen.getAllByText('Sekali datang')).toHaveLength(2)

    await user.click(screen.getByRole('link', { name: 'Ubah' }))
    await heading('Ubah Data Anak')
    expect(choice('Sekali datang')).toHaveAttribute('aria-pressed', 'true')
    server.calls.length = 0
    await user.click(choice('Anak tetap'))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    // Tulisan yang sama ada di formnya, jadi tunggu profilnya terbuka dulu.
    await heading('Yemima Contoh')
    expect(await screen.findByText('Anak tetap')).toBeInTheDocument()
    expect(server.calls.find((call) => call.startsWith('PATCH'))).toMatch(/\{"one_time":false\}$/)
    expect(await saved()).toEqual([{ one_time: false }])
  })
  it('AN-18 tandanya tampil di daftar anak, dan bisa disaring', async () => {
    await server.query("update public.kids set one_time = true where name = 'Dominic Suryanto'")
    await server.openAs('pembina', '/anak?status=sekali')
    expect(await screen.findByText('1 dari 20 anak')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Dominic Suryanto/ })).toHaveTextContent('Sekali datang')
    server.open('/anak?status=tetap')
    expect(await screen.findByText('19 dari 20 anak')).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: /(hadir|poin)$/ })) expect(link).not.toHaveTextContent('Sekali datang')
  })
})
