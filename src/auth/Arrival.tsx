import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { Confetti, HoppingKids } from '../components/Art'
import { Button } from '../components/ui'
import { branch } from '../config/current'
import type { Role } from '../domain/account'
import { text } from '../text/id'
import { Backdrop } from './Backdrop'
import { useSession } from './session'

/** Halaman terakhir sebelum aplikasinya terbuka. Muncul sekali untuk setiap akun. */
export function Arrival({ name, role }: { name: string; role: Role }) {
  const { finishWelcome } = useSession()
  const navigate = useNavigate()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const enter = () => {
    navigate('/', { replace: true })
    finishWelcome()
  }
  return (
    <Backdrop>
      <Confetti />
      <div className="relative my-auto flex flex-col items-center py-8 text-center">
        <HoppingKids className="w-80 max-w-full" />
        <h1 ref={heading} tabIndex={-1} className="mt-4 max-w-full animate-pop text-4xl leading-tight break-words outline-none">
          {text.arrival.title} <span className="block">{text.account.kak(name)}!</span>
        </h1>
        <p className="mt-3 max-w-sm rounded-3xl bg-surface/90 px-5 py-3 text-lg">
          {role === 'superadmin' ? text.arrival.superadmin : text.arrival.pembina(branch.name)}
        </p>
        <Button onClick={enter} className="mt-7 min-h-15 w-full max-w-sm text-xl">{text.arrival.enter}</Button>
      </div>
    </Backdrop>
  )
}
