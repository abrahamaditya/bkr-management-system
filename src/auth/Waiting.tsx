import { Check, DoorOpen, Hourglass } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Peekers } from '../components/Art'
import { Button, keyStyle } from '../components/ui'
import { WhatsAppIcon } from '../components/WhatsAppIcon'
import type { Profile } from '../domain/account'
import { errorText } from '../lib/connection'
import { text } from '../text/id'
import { Backdrop } from './Backdrop'
import { Onboarding } from './Onboarding'
import { useSession } from './session'

const copy = text.waiting
const CHECK_EVERY = 15_000
const ADMIN_WA = ((import.meta.env.VITE_ADMIN_WHATSAPP as string | undefined) ?? '').replace(/\D/g, '')

export function Waiting({ profile }: { profile: Profile }) {
  const { refresh, signOut } = useSession()
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState<'idle' | 'busy' | 'notYet' | 'offline'>('idle')
  const editing = params.has('langkah')

  // Begitu disetujui, halaman ini berganti sendiri. Yang tidak terlihat di layar tidak ikut memeriksa.
  useEffect(() => {
    if (editing) return
    const look = () => void (document.visibilityState === 'visible' && refresh())
    const timer = setInterval(look, CHECK_EVERY)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [refresh, editing])

  if (editing) return <Onboarding initial={profile} />

  const check = async () => {
    setState('busy')
    setState((await refresh().catch(() => false)) ? 'notYet' : 'offline')
  }
  const steps = [
    { label: copy.sent, icon: Check, look: 'bg-success text-on-face' },
    { label: copy.approval, icon: Hourglass, look: 'bg-sun text-shade' },
    { label: copy.enter, icon: DoorOpen, look: 'bg-line text-muted' },
  ]
  const message = encodeURIComponent(copy.message(profile.fullName, `${window.location.origin}/akun`))
  return (
    <Backdrop
      top={
        <div className="text-center">
          <h1 className="text-3xl leading-tight font-extrabold break-words sm:text-4xl">{copy.title(profile.nickname)}</h1>
          <Peekers className="mx-auto mt-5 w-72" />
        </div>
      }
    >
      <div className="flex flex-col items-center text-center">
        <div className="w-full">
          <ol aria-label={copy.steps} className="text-left">
            {steps.map(({ label, icon: Icon, look }, i) => (
              <li key={label} aria-current={i === 1 ? 'step' : undefined} className="relative flex items-center gap-4 pb-5 last:pb-0">
                {i < 2 && <span className={`absolute top-6 left-[1.35rem] h-full w-1.5 ${i === 0 ? 'bg-success' : 'bg-line'}`} aria-hidden="true" />}
                <span className={`relative inline-flex size-12 shrink-0 items-center justify-center rounded-full ${look}`}>
                  {i === 1 && <span className="absolute inset-0 animate-halo rounded-full bg-sun" aria-hidden="true" />}
                  <Icon size={24} strokeWidth={3} aria-hidden="true" className="relative" />
                </span>
                <span className={`text-lg leading-snug font-bold ${i === 2 ? 'text-muted' : ''}`}>{label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-line pt-4">{copy.body}</p>
          <a href={`https://wa.me/${ADMIN_WA}?text=${message}`} target="_blank" rel="noopener noreferrer" className="key mt-4 w-full px-3 leading-tight" style={keyStyle('success')}>
            <WhatsAppIcon size={24} plain />
            {copy.tell}
          </a>
          <Button tone="plain" disabled={state === 'busy'} onClick={() => void check()} className="mt-3 w-full">
            {state === 'busy' ? copy.checking : copy.check}
          </Button>
          <p role="status" className="mt-2 font-bold empty:hidden">
            {state === 'notYet' ? copy.notYet : state === 'offline' ? errorText('offline') : ''}
          </p>
        </div>
        <div className="mt-3 flex">
          <button type="button" onClick={() => setParams({ langkah: '5' })} className="min-h-12 px-4 font-bold text-primary">{copy.edit}</button>
          <button type="button" onClick={() => void signOut()} className="min-h-12 px-4 font-bold text-primary">{text.account.signOut}</button>
        </div>
      </div>
    </Backdrop>
  )
}
