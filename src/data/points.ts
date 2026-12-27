import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../components/data'
import { applyChange, NO_POINTS, type PointChange, type PointRow } from '../domain/points'
import { text, type ErrorCode } from '../text/id'
import { AppError, type KidDetail } from './api'
import { useData } from './provider'

/**
 * Perubahan poin satu anak. Angkanya langsung berubah saat disentuh, lalu dikirim satu per satu sesuai urutan,
 * jadi petugas bisa menekan tambah berkali-kali tanpa menunggu.
 */
export function usePointChanges(kidId: string, period: string, saved: PointRow | null) {
  const { api } = useData()
  const queries = useQueryClient()
  const toast = useToast()
  const queue = useRef<PointChange[]>([])
  const sending = useRef(false)
  const shown = useRef(true)
  // Jawaban database dan sisa antrean disimpan bersama. Kalau terpisah, angkanya sempat turun lalu naik lagi.
  const [{ answer, waiting }, setState] = useState<{ answer: PointRow | null; waiting: PointChange[] }>({ answer: null, waiting: [] })
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  useEffect(() => {
    shown.current = true
    return () => void (shown.current = false)
  }, [])
  useEffect(() => setState((state) => (state.answer ? { ...state, answer: null } : state)), [saved])

  const key = ['kid', kidId, period]
  const send = (change: PointChange) =>
    'gemar' in change ? api.setGemar(kidId, period, change.gemar) : api.adjustPoints(kidId, period, change.category, change.delta)

  async function sendAll() {
    if (sending.current) return
    sending.current = true
    try {
      while (queue.current[0]) {
        const points = await send(queue.current[0])
        queue.current = queue.current.slice(1)
        setState({ answer: points, waiting: queue.current })
        // Data lama yang masih di jalan tidak boleh menimpa jawaban ini.
        await queries.cancelQueries({ queryKey: key })
        queries.setQueryData<KidDetail | null>(key, (detail) => detail && { ...detail, points })
      }
    } catch (error) {
      queue.current = []
      setState({ answer: null, waiting: [] })
      setProblem(error instanceof AppError ? error.code : 'unknown')
      // Layarnya sudah ditinggalkan, jadi petugas perlu diberi tahu di layar yang sekarang.
      if (!shown.current) toast(text.points.failedToast)
    } finally {
      sending.current = false
      void queries.invalidateQueries()
    }
  }

  return {
    points: waiting.reduce(applyChange, answer ?? saved ?? NO_POINTS),
    problem,
    change(change: PointChange) {
      setProblem(null)
      queue.current = [...queue.current, change]
      setState((state) => ({ ...state, waiting: queue.current }))
      void sendAll()
    },
  }
}

export function usePointHistory(kidId: string, period: string, enabled: boolean) {
  const { api } = useData()
  return useQuery({ queryKey: ['point-history', kidId, period], queryFn: () => api.pointHistory(kidId, period), enabled })
}

export function usePeriodSummary(period: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['period-summary', period], queryFn: () => api.periodSummary(period), staleTime: 0, refetchInterval: 30_000 })
}
