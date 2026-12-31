import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { heading, pickTime, startServer, type TestServer } from '../test/app'

let server: TestServer
beforeEach(async () => {
  server = await startServer()
})
const field = (name: string) => screen.findByRole<HTMLInputElement>('textbox', { name })

describe('AN-17 isian nama otomatis Capital Case', () => {
  it('huruf depannya besar selagi diketik, dan sisanya rapi begitu pindah isian', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama Lengkap')
    await user.type(name, 'yemima contoh')
    expect(name).toHaveValue('Yemima Contoh')
    await user.type(await field('Papi'), 'BAPAK CONTOH')
    await user.type(await field('Nama Sekolah'), 'sd bpk contoh')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima Contoh')
    expect(await server.query("select name, father_name, school from public.kids where name ilike 'yemima contoh'")).toEqual([
      { name: 'Yemima Contoh', father_name: 'Bapak Contoh', school: 'SD BPK Contoh' },
    ])
  })

  it('Enter merapikan nama dan pindah ke isian berikutnya, tidak langsung menyimpan', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama Lengkap')
    await user.type(name, 'YOSUA MANDAGI{Enter}')
    expect(name).toHaveValue('Yosua Mandagi')
    expect(await field('Tanggal')).toHaveFocus()
    await user.type(await field('Alamat'), 'Jalan Contoh 1')
    await user.click(await field('Nomor HP'))
    await user.keyboard('0812{Enter}')
    expect(await field('Alamat')).toHaveFocus()
    expect(await server.query("select 1 from public.kids where name = 'Yosua Mandagi'")).toEqual([])
  })

  it('tulisan yang dikembalikan kakak tidak diubah lagi', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama Lengkap')
    fireEvent.change(name, { target: { value: 'Yemima de Contoh' } })
    await user.click(name)
    await user.tab()
    expect(name).toHaveValue('Yemima De Contoh')
    fireEvent.change(name, { target: { value: 'Yemima de Contoh' } })
    await user.click(name)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima de Contoh')
  })

  it('nama kegiatan ikut rapi, jadi Menara Doa tetap dikenali', async () => {
    const user = await server.openAs('pembina', '/kegiatan/baru')
    await user.click(await screen.findByRole('button', { name: 'Lainnya' }))
    await user.type(await field('Tulis Nama Kegiatan'), 'menara doa untuk anak')
    await pickTime(user, 'Jam Mulai', '16:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: /^16\.00Menara Doa untuk Anak/ })).toBeInTheDocument()
  })

  it('nama lengkap dan nama panggilan di akun baru', async () => {
    const user = server.openSignedIn('baru')
    await user.click(await screen.findByRole('button', { name: 'Mulai' }))
    const name = await field('Siapa nama lengkap Kakak?')
    await user.clear(name)
    await user.type(name, 'NATHANIA pramesti{Enter}')
    const nickname = await field('Anak-anak memanggil Kakak siapa?')
    expect(screen.getByRole('button', { name: 'Nathania' })).toBeInTheDocument()
    await user.type(nickname, 'nia')
    expect(screen.getByText(/Kak Nia/)).toBeInTheDocument()
  })

  it('nama lama yang tidak disentuh tidak ikut berubah', async () => {
    await server.query("update public.kids set name = 'YEMIMA contoh' where id = (select min(id) from public.kids)")
    const [kid] = await server.query<{ id: string }>('select min(id) as id from public.kids')
    const user = await server.openAs('pembina', `/anak/${kid!.id}/ubah`)
    await user.click(await field('Nama Lengkap'))
    await user.clear(await field('Nama Sekolah'))
    await user.type(await field('Nama Sekolah'), 'sd baru')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(async () =>
      expect(await server.query('select name, school from public.kids where id = $1', [kid!.id])).toEqual([{ name: 'YEMIMA contoh', school: 'SD Baru' }]),
    )
  })

  it('kata yang sedang disusun keyboard HP tidak diganggu', async () => {
    await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama Lengkap')
    fireEvent.input(name, { target: { value: 'y' }, isComposing: true })
    expect(name).toHaveValue('y')
    fireEvent.blur(name)
    expect(name).toHaveValue('Y')
  })
})
