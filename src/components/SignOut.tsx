import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useSession } from '../auth/session'
import { useUnsent } from '../data/outbox'
import { hasDrafts } from '../data/service-report'
import { text } from '../text/id'
import { Button, Sheet } from './ui'

/** Kalau masih ada absen yang belum terkirim atau isian laporan yang belum tersimpan, keluar ditanyakan dulu. */
export function SignOut({ iconOnly = false }: { iconOnly?: boolean }) {
  const { signOut } = useSession()
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<{ drafts: boolean } | null>(null)
  const unsent = useUnsent().filter((item) => !item.refused).length
  const leave = () => {
    setBusy(true)
    void signOut()
  }
  const start = () => {
    const drafts = hasDrafts()
    if (unsent > 0 || drafts) setAsking({ drafts })
    else leave()
  }
  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          disabled={busy}
          onClick={start}
          aria-label={text.account.signOut}
          title={text.account.signOut}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60"
        >
          <LogOut size={22} strokeWidth={2.6} aria-hidden="true" />
        </button>
      ) : (
        <Button tone="plain" disabled={busy} onClick={start} className="shrink-0 gap-2 px-3 text-base">
          <LogOut size={20} strokeWidth={2.6} aria-hidden="true" />
          {text.account.signOut}
        </Button>
      )}
      {asking && (
        <Sheet title={unsent > 0 ? text.unsent.leaveTitle(unsent) : text.unsent.draftTitle} onClose={() => setAsking(null)}>
          {unsent > 0 && <p className="mt-2 text-lg text-muted">{text.unsent.leaveBody}</p>}
          {asking.drafts && <p className="mt-2 text-lg text-muted">{text.unsent.draftBody}</p>}
          <div className="mt-6 grid gap-3">
            <Button tone="danger" disabled={busy} onClick={leave}>{text.account.signOut}</Button>
            <Button tone="plain" onClick={() => setAsking(null)}>{text.cancel}</Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
