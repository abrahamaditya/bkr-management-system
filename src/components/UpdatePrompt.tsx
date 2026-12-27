import { useRegisterSW } from 'virtual:pwa-register/react'
import { text } from '../text/id'
import { Button } from './ui'

export function UpdatePrompt() {
  const {
    needRefresh: [ready, setReady],
    updateServiceWorker,
  } = useRegisterSW()
  if (!ready) return null
  return (
    <div
      role="status"
      className="card fixed inset-x-4 bottom-28 z-30 mx-auto flex max-w-md animate-rise items-center gap-2 p-4 lg:right-6 lg:bottom-6 lg:left-auto"
    >
      <p className="flex-1 font-bold">{text.update.title}</p>
      <Button tone="plain" className="px-4 text-base" onClick={() => setReady(false)}>
        {text.update.later}
      </Button>
      <Button className="px-4 text-base" onClick={() => void updateServiceWorker()}>
        {text.update.install}
      </Button>
    </div>
  )
}
