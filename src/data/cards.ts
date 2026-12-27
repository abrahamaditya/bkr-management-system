import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CardBatch } from './api'
import { useAction, useData } from './provider'

export function useCards() {
  const { api } = useData()
  return useQuery({ queryKey: ['cards'], queryFn: () => api.cards() })
}
export function useCardBatch(id: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['card-batch', id], queryFn: () => api.cardBatch(id) })
}
export function useKidCard(kidId: string) {
  const { api } = useData()
  return useQuery({ queryKey: ['kid-card', kidId], queryFn: () => api.kidCard(kidId) })
}
export function useCardPayments() {
  const { api } = useData()
  return useQuery({ queryKey: ['card-payments'], queryFn: () => api.cardPayments() })
}

/** KR-2. Tandanya langsung berubah begitu tersimpan, supaya membagikan banyak kartu tidak terasa menunggu. */
export function useDeliver(batchId: string) {
  const queries = useQueryClient()
  return useAction(async (api, { kidId, delivered }: { kidId: string; delivered: boolean }) => {
    await api.changeKid(kidId, { cardDelivered: delivered })
    queries.setQueryData<CardBatch | null>(['card-batch', batchId], (batch) =>
      batch && { ...batch, kids: batch.kids.map((kid) => (kid.id === kidId ? { ...kid, delivered } : kid)) },
    )
  })
}
