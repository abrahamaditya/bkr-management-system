// Status notifikasi di browser ini, digabung dengan pengaturan akunnya di database.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { branch } from '../config/current'
import { currentSubscription, pushBlocker, syncPush } from '../lib/push'
import { useData } from './provider'

export function usePush() {
  const { api } = useData()
  return useQuery({
    queryKey: ['push'],
    enabled: branch.features.serviceSchedule,
    queryFn: async () => {
      const subscription = await currentSubscription()
      return { blocker: pushBlocker(), endpoint: subscription?.endpoint ?? null, settings: await api.pushSettings(subscription?.endpoint ?? null) }
    },
  })
}

/** Memperbarui alamat push setiap aplikasi dibuka, dan membuka halaman dari notifikasi yang diketuk. */
export function PushLink() {
  const { api } = useData()
  const queries = useQueryClient()
  const navigate = useNavigate()
  useEffect(() => {
    if (!branch.features.serviceSchedule || !('serviceWorker' in navigator)) return
    syncPush(api).then(() => queries.invalidateQueries({ queryKey: ['push'] }), () => {})
    const open = (event: MessageEvent<{ type?: string; url?: string }>) => {
      if (event.data?.type === 'buka' && event.data.url) void navigate(event.data.url)
    }
    navigator.serviceWorker.addEventListener('message', open)
    return () => navigator.serviceWorker.removeEventListener('message', open)
  }, [])
  return null
}
