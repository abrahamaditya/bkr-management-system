import { useQuery } from '@tanstack/react-query'
import { useData } from './provider'

// Berisi nomor HP orang tua, jadi tidak disimpan di HP.
export function useMyFlock() {
  const { api } = useData()
  return useQuery({ queryKey: ['flock', 'mine'], queryFn: () => api.myFlock() })
}
export function useFlockOverview() {
  const { api } = useData()
  return useQuery({ queryKey: ['flock', 'overview'], queryFn: () => api.flockOverview() })
}
export function useHelperFlock(helperId: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['flock', helperId], queryFn: () => api.helperFlock(helperId) })
}
/** Siapa menggembalakan siapa. Hanya superadmin yang bisa mengambilnya (GB-3). */
export function useShepherds(enabled = true) {
  const { api } = useData()
  return useQuery({ queryKey: ['shepherds'], queryFn: () => api.shepherds(), enabled })
}
/** GB-8, hanya untuk superadmin. Tanpa kidId, riwayat semua anak. */
export function useShepherdHistory(kidId: string | null, enabled = true) {
  const { api } = useData()
  return useQuery({ queryKey: ['shepherd-history', kidId], queryFn: () => api.shepherdHistory(kidId), enabled })
}
