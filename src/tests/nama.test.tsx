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
    const name = await field('Nama lengkap')
    await user.type(name, 'yemima contoh')
    expect(name).toHaveValue('Yemima Contoh')
    await user.type(await field('Orang tua'), 'IBU CONTOH')
    await user.type(await field('Sekolah'), 'sd bpk contoh')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await heading('Yemima Contoh')
    expect(await server.query("select name, parent_name, school from public.kids where name ilike 'yemima contoh'")).toEqual([
      { name: 'Yemima Contoh', parent_name: 'Ibu Contoh', school: 'SD BPK Contoh' },
    ])
  })

  it('Enter tanpa pindah isian tetap menyimpan nama yang sudah rapi', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    await user.type(await field('Nama lengkap'), 'YOSUA MANDAGI{Enter}')
    await heading('Yosua Mandagi')
  })

  it('tulisan yang dikembalikan kakak tidak diubah lagi', async () => {
    const user = await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama lengkap')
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
    await user.type(await field('Tulis nama kegiatan'), 'menara doa untuk anak')
    await pickTime(user, 'Jam mulai', '16:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('link', { name: /^Menara Doa untuk Anak16\.00/ })).toBeInTheDocument()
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
    await user.click(await field('Nama lengkap'))
    await user.clear(await field('Sekolah'))
    await user.type(await field('Sekolah'), 'sd baru')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(async () =>
      expect(await server.query('select name, school from public.kids where id = $1', [kid!.id])).toEqual([{ name: 'YEMIMA contoh', school: 'SD Baru' }]),
    )
  })

  it('kata yang sedang disusun keyboard HP tidak diganggu', async () => {
    await server.openAs('pembina', '/anak/baru')
    const name = await field('Nama lengkap')
    fireEvent.input(name, { target: { value: 'y' }, isComposing: true })
    expect(name).toHaveValue('y')
    fireEvent.blur(name)
    expect(name).toHaveValue('Y')
  })
})
