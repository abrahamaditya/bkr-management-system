import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { branch } from '../config/current'
import type { Api, AttendanceReport, ReportFilter } from './api'
import { cardsQuery, paymentsQuery } from './cards'
import { useData } from './provider'
import { helpersQuery } from './roster'

// Rekap tidak ikut disimpan di HP, karena daftar FU-1 berisi nomor HP.
const attendanceQuery = (api: Api, scope: string, view: string, filter: ReportFilter) =>
  queryOptions({ queryKey: ['report', scope, view, filter], queryFn: () => api.attendanceReport(scope, filter) })

/** view: sudut pandang dan ibadahnya, supaya angka satu ibadah tidak sempat tampil di halaman ibadah lain. */
export function useAttendanceReport(scope: string, view: string, filter: ReportFilter, enabled = true) {
  const { api } = useData()
  return useQuery({
    ...attendanceQuery(api, scope, view, filter),
    enabled,
    // Saat mengganti filter, grafik lama tetap terlihat sampai yang baru datang.
    placeholderData: (previous: AttendanceReport | undefined, query) => (query?.queryKey[2] === view ? previous : undefined),
  })
}
export function usePointsReport(period: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['points-report', period], queryFn: () => api.pointsReport(period), enabled: branch.features.points })
}
export function useFollowUp(scope: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['follow-up', scope], queryFn: () => api.followUp(scope), enabled: branch.features.followUp })
}

/** Yang hanya dimuat saat bagiannya dibuka, untuk unduhan rekap lengkap. served: nama ibadah yang dihitung di LP-11. */
export function useRecapSources() {
  const { api } = useData()
  const queries = useQueryClient()
  const fresh = { staleTime: 60_000 }
  return async (scope: string, served: ReportFilter) => {
    const [report, helpers, cards, payments] = await Promise.all([
      queries.fetchQuery({ ...attendanceQuery(api, scope, 'pembina', served), ...fresh }),
      queries.fetchQuery({ ...helpersQuery(api), ...fresh }),
      queries.fetchQuery({ ...cardsQuery(api), ...fresh }),
      queries.fetchQuery({ ...paymentsQuery(api), ...fresh }),
    ])
    return { report, helpers, cards, payments }
  }
}
