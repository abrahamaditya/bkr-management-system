import { Check, DoorOpen, Hourglass, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { KidTrio } from '../components/Art'
import { Button, keyStyle } from '../components/ui'
import type { Profile } from '../domain/account'
import { text } from '../text/id'
import { Backdrop } from './Backdrop'
import { Onboarding } from './Onboarding'
import { useSession } from './session'

const copy = text.waiting
const CHECK_EVERY = 15_000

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
    <Backdrop>
      <div className="my-auto flex flex-col items-center py-8 text-center">
        <KidTrio className="w-56" />
        <h1 className="mt-2 text-3xl leading-tight break-words">{copy.title(profile.nickname)}</h1>
        <div className="card mt-5 w-full p-5">
          <ol aria-label={copy.steps} className="text-left">
            {steps.map(({ label, icon: Icon, look }, i) => (
              <li key={label} aria-current={i === 1 ? 'step' : undefined} className="relative flex items-center gap-4 pb-5 last:pb-0">
                {i < 2 && <span className={`absolute top-6 left-[1.35rem] h-full w-1.5 ${i === 0 ? 'bg-success' : 'bg-line'}`} aria-hidden="true" />}
                <span className={`relative inline-flex size-12 shrink-0 items-center justify-center rounded-full ${look}`}>
                  {i === 1 && <span className="absolute inset-0 animate-halo rounded-full bg-sun" aria-hidden="true" />}
                  <Icon size={24} strokeWidth={3} aria-hidden="true" className="relative" />
                </span>
                <span className={`text-lg leading-snug font-extrabold ${i === 2 ? 'text-muted' : ''}`}>{label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t-2 border-line pt-4">{copy.body}</p>
          <a href={`https://wa.me/?text=${message}`} target="_blank" rel="noopener noreferrer" className="key mt-4 w-full px-3 leading-tight" style={keyStyle('success')}>
            <MessageCircle size={22} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
            {copy.tell}
          </a>
          <Button tone="plain" disabled={state === 'busy'} onClick={() => void check()} className="mt-3 w-full">
            {state === 'busy' ? copy.checking : copy.check}
          </Button>
          <p role="status" className="mt-2 font-bold empty:hidden">
            {state === 'notYet' ? copy.notYet : state === 'offline' ? text.login.problems.offline : ''}
          </p>
        </div>
        <div className="mt-4 flex rounded-full bg-surface/90 px-2">
          <button type="button" onClick={() => setParams({ langkah: '5' })} className="min-h-12 px-4 font-bold text-primary">{copy.edit}</button>
          <button type="button" onClick={() => void signOut()} className="min-h-12 px-4 font-bold text-primary">{text.account.signOut}</button>
        </div>
      </div>
    </Backdrop>
  )
}
