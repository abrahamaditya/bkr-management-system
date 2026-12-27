import { Component, useState, type ReactNode } from 'react'
import { forgetSaved } from '../data/cache-key'
import { text } from '../text/id'
import { KidTrio } from './Art'
import { Button } from './ui'

const happens = (target: EventTarget, name: string, limitMs: number) =>
  new Promise<void>((done) => {
    target.addEventListener(name, () => done(), { once: true })
    setTimeout(done, limitMs)
  })

/** Salinan data di HP dan versi aplikasi yang lama bisa menjadi penyebabnya, jadi dua-duanya diganti lebih dulu. */
async function startOver() {
  if (navigator.onLine) {
    forgetSaved()
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const app = await workers?.getRegistration().catch(() => undefined)
    await app?.update().catch(() => {})
    if (app?.installing) await happens(app.installing, 'statechange', 10_000)
    if (workers && app?.waiting) {
      const replaced = happens(workers, 'controllerchange', 3000)
      app.waiting.postMessage({ type: 'SKIP_WAITING' })
      await replaced
    }
  }
  location.reload()
}

/** Tanpa ini, satu galat di satu halaman mengosongkan seluruh layar. */
export class Crash extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null }
  static getDerivedStateFromError = (error: unknown) => ({ error: error ?? 'null' })
  render() {
    return this.state.error === null ? this.props.children : <Broken error={this.state.error} />
  }
}

function Broken({ error }: { error: unknown }) {
  const [busy, setBusy] = useState(false)
  return (
    <div role="alert" className="mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center px-6 text-center">
      <KidTrio className="w-52" />
      <h1 className="mt-5 text-3xl leading-tight">{text.crash.title}</h1>
      <p className="mt-2 mb-6 text-lg text-muted">{text.crash.body}</p>
      <Button
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void startOver()
        }}
      >
        {busy ? text.login.opening : text.crash.reload}
      </Button>
      {/* Bukan Link, karena aplikasinya dimulai lagi dari awal. */}
      <a href="/" className="mt-2 min-h-11 content-center px-4 font-bold text-primary">{text.attend.toToday}</a>
      <p className="mt-4 max-w-full text-sm wrap-break-word text-muted">{String(error).slice(0, 200)}</p>
    </div>
  )
}
