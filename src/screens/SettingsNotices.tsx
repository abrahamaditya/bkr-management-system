import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Send } from 'lucide-react'
import { useState } from 'react'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, Toggle } from '../components/form'
import { Button } from '../components/ui'
import type { AppError, NoticeChoices, PushSettings } from '../data/api'
import { useAction, useData } from '../data/provider'
import { usePush } from '../data/push'
import { savePrefs, useDevicePrefs } from '../lib/device'
import { turnOffPush, turnOnPush, syncPush, type PushBlocker } from '../lib/push'
import { text } from '../text/id'
import { Group } from './Settings'

const copy = text.settings.notices
const KINDS = ['jadwal', 'besok', 'doa', 'laporan'] as const

/** NT-1 sampai NT-6 */
export function Notices() {
  const query = usePush()
  return (
    <Group title={copy.title}>
      <Loaded query={query}>
        {({ blocker, endpoint, settings }) => (blocker ? <Blocked reason={blocker} /> : <Choices key={String(settings.on)} endpoint={endpoint} settings={settings} />)}
      </Loaded>
    </Group>
  )
}

const Blocked = ({ reason }: { reason: PushBlocker }) => (
  <>
    <p className={reason === 'denied' ? 'rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn' : 'text-lg leading-snug'}>{copy.blocked[reason]}</p>
    {reason === 'install' && (
      <>
        <ol className="mt-3 space-y-2">
          {copy.steps.map((step, i) => (
            <li key={step} className="flex items-start gap-3 leading-snug font-bold">
              <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-lg text-primary">{i + 1}</span>
              <span className="pt-1">{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[0.95rem] text-muted">{copy.version}</p>
      </>
    )}
  </>
)

function Choices({ endpoint, settings }: { endpoint: string | null; settings: PushSettings }) {
  const { api } = useData()
  const queries = useQueryClient()
  const toast = useToast()
  const { quietNotices } = useDevicePrefs()
  const [choices, setChoices] = useState<NoticeChoices>({ jadwal: settings.jadwal, besok: settings.besok, doa: settings.doa, laporan: settings.laporan })
  const power = useMutation<string, AppError, boolean>({
    mutationFn: async (on) => {
      if (!on) {
        await turnOffPush(api)
        return copy.turnedOff
      }
      return (await turnOnPush(api)) ? copy.turnedOn : copy.dismissed
    },
    onSuccess: (message) => toast(message),
    onSettled: () => queries.invalidateQueries({ queryKey: ['push'] }),
  })
  const save = useAction((api, next: NoticeChoices) => api.saveNoticeChoices(next))
  const quiet = useAction((api) => syncPush(api))
  const sample = useAction((api) => api.sendSampleNotice(endpoint!))
  return (
    <>
      {!settings.linked && <p className="mb-4 rounded-2xl bg-warn-soft px-4 py-3 leading-snug font-bold text-warn">{copy.notLinked}</p>}
      <Toggle label={copy.on} body={copy.onBody} checked={power.isPending ? power.variables : settings.on} onChange={(on) => !power.isPending && power.mutate(on)} />
      <ErrorNote error={power.error ?? save.error ?? quiet.error ?? sample.error} className="mt-3" />
      {settings.on && (
        <>
          <div className="mt-4 border-t-2 border-line pt-4">
            <h3 className="mb-3 text-lg leading-tight">{copy.kinds}</h3>
            <div className="space-y-4">
              {KINDS.map((kind) => (
                <Toggle
                  key={kind}
                  label={copy[kind]}
                  body={copy[`${kind}Body`]}
                  checked={choices[kind]}
                  onChange={(on) => {
                    const next = { ...choices, [kind]: on }
                    setChoices(next)
                    save.mutate(next, { onError: () => setChoices(choices) })
                  }}
                />
              ))}
            </div>
            <p className="mt-4 text-[0.95rem] leading-snug text-muted">{copy.leave}</p>
          </div>
          <div className="mt-4 border-t-2 border-line pt-4">
            <Toggle
              label={copy.quiet}
              body={copy.quietBody}
              checked={quietNotices}
              onChange={(next) => {
                savePrefs({ quietNotices: next })
                quiet.mutate(undefined, { onError: () => savePrefs({ quietNotices: !next }) })
              }}
            />
            <Button tone="plain" className="mt-4 w-full" disabled={sample.isPending} onClick={() => sample.mutate(undefined, { onSuccess: () => toast(copy.sampleSent) })}>
              <Send size={20} strokeWidth={2.8} aria-hidden="true" />
              {copy.sample}
            </Button>
          </div>
        </>
      )}
    </>
  )
}
