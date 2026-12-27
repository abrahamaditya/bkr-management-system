import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded } from '../components/data'
import { ErrorNote, FormPage, TextField } from '../components/form'
import { Button, KeepPeriod, keyStyle } from '../components/ui'
import { branch } from '../config/current'
import type { PeriodSummary } from '../data/api'
import { useUnsent } from '../data/outbox'
import { usePeriodSummary } from '../data/points'
import { useAction, useData } from '../data/provider'
import { formatClock, formatMediumDate, toInstant } from '../domain/time'
import { text } from '../text/id'

/** AK-6. Yang menjaga izinnya tetap database. */
export function ClosePeriod() {
  const { role } = useSession()
  return branch.features.points && role === 'superadmin' ? <Closing /> : <Navigate to="/menu" replace />
}

function Closing() {
  const { currentScope, setScope } = useData()
  // Setelah ditutup, currentScope berganti. Layar ini tetap membahas periode yang tadi dibuka.
  const [period] = useState(currentScope)
  const [opened, setOpened] = useState<string | null>(null)
  if (opened)
    return (
      <div className="flex flex-col items-center px-6 pt-20 text-center">
        <KidTrio className="w-60" />
        <h1 className="mt-5 text-3xl"><KeepPeriod>{text.period.done(opened)}</KeepPeriod></h1>
        <p className="mt-1 text-lg text-muted">{text.period.doneBody(period)}</p>
        <Link to="/" className="key mt-6" style={keyStyle('primary')}>{text.attend.toToday}</Link>
      </div>
    )
  return (
    <FormPage title={text.period.closeTitle(period)} fallback="/menu">
      <Summary
        period={period}
        onClosed={(next) => {
          setScope(next)
          setOpened(next)
        }}
      />
    </FormPage>
  )
}

const COUNTS = ['services', 'attendance', 'kids', 'points'] as const

function Summary({ period, onClosed }: { period: string; onClosed: (next: string) => void }) {
  const query = usePeriodSummary(period)
  return <Loaded query={query}>{(summary) => <Confirm period={period} summary={summary} onClosed={onClosed} />}</Loaded>
}

function Confirm({ period, summary, onClosed }: { period: string; summary: PeriodSummary; onClosed: (next: string) => void }) {
  const [typed, setTyped] = useState('')
  const unsent = useUnsent().filter((item) => !item.refused).length
  const close = useAction((api, name: string) => api.closePeriod(name))
  const blocked = summary.open.length > 0 || unsent > 0
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        close.mutate(period, { onSuccess: onClosed })
      }}
    >
      <div role="alert">
        {summary.open.length > 0 && (
          <p className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">
            {text.period.live(summary.open.map((service) => service.name))}
          </p>
        )}
        {unsent > 0 && <p className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{text.period.unsent(unsent)}</p>}
      </div>

      <section className="card p-5">
        <h2 className="text-xl">{text.period.summary}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3">
          {COUNTS.map((name) => (
            <div key={name} className="flex flex-col-reverse justify-end rounded-2xl bg-primary-soft px-4 py-3">
              <dt className="leading-tight font-bold text-muted">{text.period.counts[name]}</dt>
              <dd className="font-display text-3xl leading-tight font-bold text-primary tabular-nums">{summary[name].toLocaleString('id-ID')}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card mt-4 p-5">
        <h2 className="text-xl">{text.period.after}</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 marker:text-muted">
          <li>{text.period.locks(period)}</li>
          <li>{text.period.opens(summary.next)}</li>
          {summary.moving.length > 0 && (
            <li>
              {text.period.moves(summary.moving.length, summary.next)}
              <ul className="mt-1 max-h-48 overflow-y-auto font-bold">
                {summary.moving.map((service) => (
                  <li key={service.id}>
                    {text.period.service(service.name, formatMediumDate(service.date), formatClock(toInstant(service.date, service.time)))}
                  </li>
                ))}
              </ul>
            </li>
          )}
          <li className="font-extrabold">{text.period.final}</li>
        </ul>
        <p className="mt-4 rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.period.otherPhones}</p>
      </section>

      <div className="mt-6">
        <TextField
          label={text.period.type(period)}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={blocked}
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <ErrorNote error={close.error} className="mt-4" />
      <Button type="submit" tone="danger" className="mt-5 w-full" disabled={blocked || typed.trim() !== period || close.isPending}>
        <Lock size={20} strokeWidth={3} aria-hidden="true" />
        {close.isPending ? text.period.closing : text.period.close}
      </Button>
    </form>
  )
}
