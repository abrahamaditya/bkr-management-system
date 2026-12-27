import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { branch } from '../config/current'
import type { ReportFilter } from './api'
import { useData } from './provider'

// Laporan dan Follow Up tidak ikut disimpan di HP, karena Follow Up berisi nomor HP.
export function useAttendanceReport(scope: string, filter: ReportFilter) {
  const { api } = useData()
  return useQuery({
    queryKey: ['report', scope, filter],
    queryFn: () => api.attendanceReport(scope, filter),
    // Saat mengganti filter, grafik lama tetap terlihat sampai yang baru datang.
    placeholderData: keepPreviousData,
  })
}
export function usePointsReport(period: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['points-report', period], queryFn: () => api.pointsReport(period), enabled: branch.features.points })
}
export function useFollowUp(scope: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['follow-up', scope], queryFn: () => api.followUp(scope) })
}
