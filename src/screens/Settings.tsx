import { Moon, Smartphone, Sun, Volume1, Volume2, type LucideIcon } from 'lucide-react'
import { useId, type CSSProperties, type ReactNode } from 'react'
import { Page } from '../components/Page'
import { Toggle } from '../components/form'
import { Chip } from '../components/ui'
import { branch } from '../config/current'
import { savePrefs, THEMES, TONE_SETS, useDevicePrefs, type Theme } from '../lib/device'
import { canVibrate, play, type FeedbackKind } from '../lib/feedback'
import { text } from '../text/id'
import { Notices } from './SettingsNotices'

const copy = text.settings

export const Settings = () => (
  <Page title={copy.title} width="2xl">
    <div className="mt-2 space-y-4">
      {branch.features.serviceSchedule && <Notices />}
      <Appearance />
      <Sound />
      <p className="px-2 text-center text-[0.95rem] font-semibold text-muted">{copy.device}</p>
    </div>
  </Page>
)

export function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="card p-5">
      <h2 id={id} className="mb-3 text-xl leading-tight">{title}</h2>
      {children}
    </section>
  )
}

const THEME_ICON: Record<Theme, LucideIcon> = { auto: Smartphone, light: Sun, dark: Moon }
function Appearance() {
  const { theme } = useDevicePrefs()
  return (
    <Group title={copy.theme.title}>
      <div role="radiogroup" aria-label={copy.theme.title} className="grid grid-cols-3 gap-2.5">
        {THEMES.map((id) => {
          const Icon = THEME_ICON[id]
          return (
            <label
              key={id}
              className="flex min-h-22 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-line text-center leading-tight font-bold text-muted has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary"
            >
              <input type="radio" name="tampilan" checked={theme === id} onChange={() => savePrefs({ theme: id })} className="sr-only" />
              <Icon size={26} strokeWidth={2.6} aria-hidden="true" />
              {copy.theme.names[id]}
            </label>
          )
        })}
      </div>
    </Group>
  )
}

const KINDS: FeedbackKind[] = ['success', 'repeat', 'error']
function Sound() {
  const { sound, volume, tone, vibrate } = useDevicePrefs()
  const volumeId = useId()
  const heard = Math.max(volume, 10)
  return (
    <Group title={copy.sound.title}>
      <Toggle label={copy.sound.on} body={copy.sound.onBody} checked={sound} onChange={(next) => savePrefs({ sound: next })} />
      {sound && (
        <div className="mt-4 space-y-4 border-t-2 border-line pt-4">
          <div>
            <div className="flex justify-between font-bold">
              <label htmlFor={volumeId}>{copy.sound.volume}</label>
              <span className="tabular-nums">{copy.sound.percent(volume)}</span>
            </div>
            <div className="flex items-center gap-3 text-muted">
              <Volume1 size={22} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
              <input
                id={volumeId}
                type="range"
                min={10}
                max={100}
                step={10}
                value={heard}
                aria-valuetext={copy.sound.percent(heard)}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  savePrefs({ volume: next })
                  play('success', tone, next)
                }}
                className="slider"
                style={{ '--at': `${((heard - 10) / 90) * 100}%` } as CSSProperties}
              />
              <Volume2 size={24} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
            </div>
          </div>
          <div role="group" aria-label={copy.sound.tone}>
            <p className="mb-2 font-bold">{copy.sound.tone}</p>
            <div className="flex flex-wrap gap-2">
              {TONE_SETS.map((id) => (
                <Chip
                  key={id}
                  active={tone === id}
                  onClick={() => {
                    savePrefs({ tone: id })
                    play('success', id, heard)
                  }}
                >
                  {copy.sound.tones[id]}
                </Chip>
              ))}
            </div>
          </div>
          <div role="group" aria-label={copy.sound.try}>
            <p className="mb-2 font-bold">{copy.sound.try}</p>
            <div className="grid grid-cols-3 gap-2">
              {KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => play(kind, tone, heard)}
                  className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-line px-2 py-2 text-center leading-tight font-bold text-primary hover:border-primary/50 active:bg-primary-soft"
                >
                  {copy.sound.kinds[kind]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[0.95rem] text-muted">{copy.sound.silent}</p>
          </div>
        </div>
      )}
      {canVibrate() && (
        <div className="mt-4 border-t-2 border-line pt-4">
          <Toggle label={copy.sound.vibrate} checked={vibrate} onChange={(next) => savePrefs({ vibrate: next })} />
        </div>
      )}
    </Group>
  )
}
