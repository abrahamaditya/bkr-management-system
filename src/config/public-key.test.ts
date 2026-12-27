import { describe, expect, it } from 'vitest'
import { BRANCHES } from './branch'
import { publicKeyProblem } from './public-key'

const url = BRANCHES.mdl.supabaseUrl
const refOf = (address: string) => new URL(address).hostname.split('.')[0]!
const legacy = (role: string, ref: string) => `kepala.${btoa(JSON.stringify({ role, ref }))}.tanda`

describe('kunci Supabase di hasil build', () => {
  it('kunci publik diterima', () => {
    expect(publicKeyProblem('sb_publishable_contoh', url)).toBeNull()
    expect(publicKeyProblem(legacy('anon', refOf(url)), url)).toBeNull()
  })
  it('kunci rahasia dan kunci cabang lain ditolak', () => {
    expect(publicKeyProblem('sb_secret_contoh', url)).toMatch(/kunci rahasia/)
    expect(publicKeyProblem(legacy('service_role', refOf(url)), url)).toMatch(/kunci rahasia/)
    expect(publicKeyProblem(legacy('anon', refOf(BRANCHES.arcadia.supabaseUrl)), url)).toMatch(/cabang lain/)
    expect(publicKeyProblem('salah tempel', url)).toMatch(/tidak dikenali/)
  })
  it('setiap cabang punya database sendiri', () => expect(BRANCHES.mdl.supabaseUrl).not.toBe(BRANCHES.arcadia.supabaseUrl))
})
