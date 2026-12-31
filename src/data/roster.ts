import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Api, Roster } from './api'
import { useAction, useData } from './provider'

// Data pembina berisi nomor HP, jadi tidak disimpan di HP. Jadwalnya disimpan karena hanya berisi nama.
export const helpersQuery = (api: Api) => queryOptions({ queryKey: ['helpers'], queryFn: () => api.helpers() })
export function useHelpers() {
  const { api } = useData()
  return useQuery(helpersQuery(api))
}
/** PB-8. Tidak disimpan di HP, dan hanya diambil untuk Super Admin. */
export function useHelperFaith(enabled: boolean) {
  const { api } = useData()
  return useQuery({ queryKey: ['helperFaith'], queryFn: () => api.helperFaith(), enabled })
}
export function useHelper(id: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['helper', id], queryFn: () => api.helper(id) })
}
export function useRoster(month: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['roster', month], queryFn: () => api.roster(month) })
}
/** NT-1: siapa yang dikabari kalau jadwal bulan itu diterbitkan sekarang. */
export function useRosterNews(month: string, enabled: boolean) {
  const { api } = useData()
  return useQuery({ queryKey: ['rosterNews', month], queryFn: () => api.rosterNews(month), enabled })
}

export function useMyRoster() {
  const { api, today } = useData()
  return useQuery({ queryKey: ['myRoster', today], queryFn: () => api.myRoster() })
}
/** Berisi alamat dan email, jadi tidak disimpan di HP. */
export function useAccounts() {
  const { api } = useData()
  return useQuery({ queryKey: ['accounts'], queryFn: () => api.accounts() })
}

interface Cell {
  rowId: string
  day: string
  helperIds: string[]
  otherNames: string[]
}
/** Namanya langsung terlihat begitu tersimpan, tanpa menunggu jadwal sebulan diambil ulang. */
export function useSetCell(month: string) {
  const queries = useQueryClient()
  return useAction(async (api, { rowId, day, helperIds, otherNames }: Cell) => {
    await api.setCell(rowId, day, helperIds, otherNames)
    queries.setQueryData<Roster>(['roster', month], (roster) =>
      roster && {
        ...roster,
        entries: [
          ...roster.entries.filter((entry) => entry.rowId !== rowId || entry.day !== day),
          ...helperIds.map((helperId) => ({ rowId, day, helperId, otherName: null })),
          ...otherNames.map((otherName) => ({ rowId, day, helperId: null, otherName })),
        ],
      },
    )
  })
}
