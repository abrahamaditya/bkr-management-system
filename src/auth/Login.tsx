import { useEffect, useState, type CSSProperties } from 'react'
import loginStage from '../assets/login-stage.webp'
import { Peekers } from '../components/Art'
import { Button } from '../components/ui'
import { branch } from '../config/current'
import { errorText } from '../lib/connection'
import { text } from '../text/id'
import { Backdrop } from './Backdrop'
import { useSession, type SignInProblem } from './session'

/** Warna dan bentuknya mengikuti ketentuan tombol masuk dari Google. */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width={24} height={24} aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

const GOOGLE = { '--key-face': '#f2f2f2', '--key-text': '#1f1f1f' } as CSSProperties

export function Login({ problem: initial }: { problem?: SignInProblem }) {
  const { signIn } = useSession()
  const [problem, setProblem] = useState<SignInProblem | null>(initial ?? null)
  const [busy, setBusy] = useState(false)

  // Menekan tombol kembali dari halaman Google menampilkan halaman ini persis seperti waktu ditinggalkan.
  useEffect(() => {
    const returned = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false)
    }
    window.addEventListener('pageshow', returned)
    return () => window.removeEventListener('pageshow', returned)
  }, [])

  async function enter() {
    setBusy(true)
    setProblem(null)
    const result = await signIn().catch(() => 'unknown' as const)
    setProblem(result)
    if (result) setBusy(false)
  }

  return (
    <Backdrop
      bg={
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[62dvh] overflow-hidden sm:hidden">
          <img src={loginStage} alt="" className="h-[130%] w-full -translate-y-[23%] object-cover opacity-12" style={{ objectPosition: '45% 50%' }} />
          <div className="absolute inset-0 bg-linear-to-b from-transparent from-10% via-stage/60 via-60% to-stage" />
        </div>
      }
      top={
        <div className="flex flex-col items-center text-center">
          <img src="/logo-bkr.webp" alt="" width={80} height={80} />
          <h1 className="mt-4 text-5xl leading-none font-extrabold">
            Absensi BKR
            <span className="mt-2 block text-2xl font-bold">{branch.name}</span>
          </h1>
          <Peekers className="mt-10 w-full max-w-90" />
        </div>
      }
    >
      <div className="text-center">
        <div role="alert">
          {problem && <p className="mb-4 rounded-3xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{problem === 'offline' ? errorText(problem) : text.login.problems[problem]}</p>}
        </div>
        <Button tone="plain" disabled={busy} onClick={() => void enter()} className="min-h-15 w-full" style={GOOGLE}>
          <GoogleMark />
          {busy ? text.login.leaving : text.login.google}
        </Button>
        <p className="mt-3 text-sm text-muted">{text.login.note(branch.name)}</p>
      </div>
    </Backdrop>
  )
}
