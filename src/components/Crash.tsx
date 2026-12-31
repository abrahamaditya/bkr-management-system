import { Component, useState, type ReactNode } from 'react'
import { forgetSaved, OUTBOX_KEY } from '../data/cache-key'
import { text } from '../text/id'
import { Trouble } from './Trouble'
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

/** Tanpa ini, satu galat di satu halaman mengosongkan seluruh layar. whole: seluruh aplikasinya yang galat, jadi menunya juga tidak ada. */
export class Crash extends Component<{ whole?: boolean; children: ReactNode }, { error: unknown }> {
  state = { error: null }
  static getDerivedStateFromError = (error: unknown) => ({ error: error ?? 'null' })
  /** Galatnya sendiri ditulis React ke konsol. Di server dev, halamannya pulih begitu kodenya diperbaiki. */
  componentDidCatch() {
    import.meta.hot?.on('vite:afterUpdate', () => location.reload())
  }
  render() {
    return this.state.error === null ? this.props.children : <Broken whole={this.props.whole} />
  }
}

/** Dibaca langsung, karena halaman ini juga dipakai kalau bagian aplikasi yang lain yang galat. */
function unsentCount() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.length : 0
  } catch {
    return 0
  }
}

function Broken({ whole }: { whole?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [unsent] = useState(unsentCount)
  return (
    <div role="alert" className={`grid place-items-center px-5 pt-6 ${whole ? 'min-h-dvh pb-6' : 'flex-1 pb-(--foot) max-lg:min-h-[80dvh]'}`}>
      <Trouble
        title={text.crash.title}
        body={
          <>
            <p>{text.crash.body}</p>
            {unsent > 0 && <p className="font-bold">{text.crash.unsent(unsent)}</p>}
          </>
        }
      >
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void startOver()
          }}
        >
          {busy ? text.crash.reloading : text.crash.reload}
        </Button>
        {/* Bukan Link, karena aplikasinya dimulai lagi dari awal. */}
        <a href="/" className="min-h-11 content-center px-4 font-bold underline decoration-2 underline-offset-4">{text.crash.home}</a>
      </Trouble>
    </div>
  )
}
