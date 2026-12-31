import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { Confetti, Greeters } from '../components/Art'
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
    <Backdrop
      top={
        <>
          <Confetti />
          <Greeters className="relative mx-auto w-88 max-w-full" />
        </>
      }
    >
      <div className="flex flex-col items-center text-center">
        <h1 ref={heading} tabIndex={-1} className="max-w-full animate-pop text-4xl leading-tight font-extrabold break-words outline-none">
          {text.arrival.title} <span className="block">{text.account.kak(name)}!</span>
        </h1>
        <p className="mt-2 max-w-sm text-lg text-muted">
          {role === 'superadmin' ? text.arrival.superadmin : text.arrival.pembina(branch.name)}
        </p>
        <Button onClick={enter} className="mt-7 min-h-15 w-full max-w-sm text-xl">{text.arrival.enter}</Button>
      </div>
    </Backdrop>
  )
}
