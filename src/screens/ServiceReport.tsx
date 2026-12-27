import { CircleCheckBig, CircleDashed, Clock3, PenLine, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, useToast } from '../components/data'
import { BackButton, ErrorNote, SaveBar } from '../components/form'
import { SignatureImage } from '../components/Signature'
import { Button } from '../components/ui'
import type { ReportContent, ReportStatus, ServiceReportDetail } from '../data/api'
import { useAction } from '../data/provider'
import { useServiceReport } from '../data/service-report'
import { rupiah } from '../domain/payments'
import { isCounting, isEditable, namesOf, servants, totalKids, weekOfMonth } from '../domain/service-report'
import { dotted, formatLongDate } from '../domain/time'
import { text } from '../text/id'
import { ReportDownloads } from './ServiceReportDownloads'
import { ReportForm } from './ServiceReportForm'
import { AdjustSheet, Card, compareText, Planned, SignSheet, whenText, whoText } from './ServiceReportParts'

const copy = text.serviceReport

const LOOK: Record<ReportStatus, { icon: LucideIcon; className: string }> = {
  belum: { icon: CircleDashed, className: 'bg-warn-soft text-warn' },
  draf: { icon: CircleDashed, className: 'bg-warn-soft text-warn' },
  menunggu: { icon: Clock3, className: 'bg-primary-soft text-primary' },
  penyesuaian: { icon: PenLine, className: 'bg-warn-soft text-warn' },
  ditandatangani: { icon: CircleCheckBig, className: 'bg-success-soft text-success' },
}
export const statusLook = (status: ReportStatus) => LOOK[status]

/** Satu laporan ibadah: diisi, dikirim, ditandatangani, lalu diunduh (LI-1 sampai LI-13). */
export function ServiceReportScreen() {
  const { serviceId = '' } = useParams()
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[env(safe-area-inset-top)] pb-8 lg:px-8 lg:pt-6">
      <header className="flex items-center gap-2 py-3">
        <BackButton fallback="/kegiatan" />
        <h1 className="text-2xl leading-tight lg:text-3xl">{copy.title}</h1>
      </header>
      <Loaded query={useServiceReport(serviceId)}>
        {(report) => (report ? <Detail key={report.service.id} report={report} /> : <p className="py-10 text-center text-lg font-bold text-muted">{copy.notFound}</p>)}
      </Loaded>
    </div>
  )
}

function Detail({ report }: { report: ServiceReportDetail }) {
  const { service, role, status, content } = report
  const editing = role !== null && content !== null && isEditable(status)
  // Setelah dikirim atau ditandatangani, status dan tombol unduhnya ada di atas.
  const before = useRef(editing)
  useEffect(() => {
    if (before.current !== editing) window.scrollTo(0, 0)
    before.current = editing
  }, [editing])
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight">{service.name}</h2>
          <p className="leading-snug font-bold text-muted">{formatLongDate(service.date)}, {dotted(service.time)}</p>
          <p className="leading-snug font-bold text-muted">{copy.week(weekOfMonth(service.date))}</p>
        </div>
        {role !== null && !editing && <ReportDownloads report={report} />}
      </div>
      <Status report={report} />
      {editing ? <ReportForm report={report} /> : content ? <Reading report={report} content={content} /> : <p className="card p-5 text-lg leading-snug font-bold">{copy.hidden}</p>}
      <div className="mt-4 grid gap-4">
        <Team report={report} />
        {report.events.length > 0 && <History report={report} />}
      </div>
    </>
  )
}

function Status({ report: { status, note, updatedAt, updatedBy, submittedAt, submittedBy, signedAt, signer } }: { report: ServiceReportDetail }) {
  const { icon: Icon, className } = LOOK[status]
  const about =
    status === 'draf' && updatedAt ? copy.filled(whoText(updatedBy), whenText(updatedAt))
    : status === 'menunggu' && submittedAt ? copy.sent(whoText(submittedBy), whenText(submittedAt))
    : status === 'ditandatangani' && signedAt ? copy.signed(signer!.name, whenText(signedAt))
    : null
  return (
    <div className={`mb-4 flex items-start gap-3 rounded-2xl px-4 py-3 ${className}`}>
      <Icon size={24} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0 leading-snug">
        <p className="text-lg font-extrabold">{copy.status[status]}</p>
        {about && <p className="font-semibold">{about}</p>}
        {status === 'penyesuaian' && (note ? <p className="font-semibold whitespace-pre-line">{copy.asked} <span className="font-extrabold">{note}</span></p> : <p className="font-semibold">{copy.askedPlain}</p>)}
      </div>
    </div>
  )
}

/** LI-9: siapa yang mengisi dan menandatangani. */
function Team({ report: { team } }: { report: ServiceReportDetail }) {
  const { role } = useSession()
  const posts = (['koordinator', 'wakil', 'penggerak', 'pencatat'] as const).map((post) => ({ post, people: team.filter((person) => person.post === post) })).filter((item) => item.people.length > 0)
  const unset = team.every((person) => person.post === 'pencatat')
  return (
    <Card title={copy.team}>
      {unset && <p className="font-bold text-warn">{copy.noTeam}</p>}
      <dl className="divide-y-2 divide-line">
        {posts.map(({ post, people }) => (
          <div key={post} className="flex justify-between gap-4 py-2">
            <dt className="shrink-0 text-muted">{copy.posts[post]}</dt>
            <dd className="text-right font-extrabold">
              {people.map((person) => <span key={person.name} className="block">{person.name}{!person.reached && <span className="block text-sm text-warn">{copy.noAccount}</span>}</span>)}
            </dd>
          </div>
        ))}
      </dl>
      {role === 'superadmin' && unset && <Link to="/koordinator" className="inline-flex min-h-11 items-center font-bold text-primary">{copy.pick}</Link>}
    </Card>
  )
}

const History = ({ report }: { report: ServiceReportDetail }) => (
  <Card title={copy.history}>
    <ol className="divide-y-2 divide-line">
      {report.events.map((event) => (
        <li key={event.id} className="py-2 leading-snug">
          <p className="font-extrabold">{copy.events[event.action]}</p>
          <p className="text-muted">{copy.by(whoText(event.by), whenText(event.at))}</p>
          {event.note && <p className="whitespace-pre-line">{event.note}</p>}
        </li>
      ))}
    </ol>
  </Card>
)

/** Laporan yang sudah dikirim. Isinya sama dengan lembar yang diunduh. */
function Reading({ report, content }: { report: ServiceReportDetail; content: ReportContent }) {
  const { service, status, signer, offering, offeringFilled } = report
  const total = totalKids(content)
  const others: [string, string][] = [
    [copy.companions, String(content.companions ?? copy.nobody)],
    [copy.hall, String(content.hall ?? copy.nobody)],
  ]
  const counters = content.tasks.filter(isCounting).flatMap((task) => task.served)
  const money: [string, string][] = [
    [copy.amount, offering !== null ? rupiah(offering) : offeringFilled ? copy.amountKept : copy.nobody],
    [copy.counters, namesOf(counters) || copy.nobody],
    [copy.receiver, content.receiver || copy.noReceiver],
  ]
  return (
    <div className="grid gap-4">
      <Card title={copy.kids}>
        <ul className="divide-y-2 divide-line">
          {content.classes.map((item) => (
            <li key={item.name} className="flex items-start justify-between gap-4 py-2">
              <div className="min-w-0 leading-snug">
                <h3 className="text-lg leading-tight">{item.name}</h3>
                {item.lesson && <p><span className="text-muted">{copy.lesson}:</span> {item.lesson}</p>}
                {item.activity && <p><span className="text-muted">{copy.activity}:</span> {item.activity}</p>}
              </div>
              <span className="font-display text-2xl leading-tight font-bold tabular-nums">{item.kids}</span>
            </li>
          ))}
          <li className="flex items-baseline justify-between gap-4 pt-3">
            <span className="text-lg font-bold">{copy.total}</span>
            <span className="font-display text-3xl leading-none font-bold tabular-nums">{total}</span>
          </li>
        </ul>
        <p className="mt-1 leading-snug text-muted">{compareText(total, service.present)}</p>
      </Card>
      <Card title={copy.others}><Facts facts={others} /></Card>
      <Card title={copy.people}>
        <dl className="divide-y-2 divide-line">
          {content.tasks.filter((task) => !isCounting(task) && task.served.length + task.planned.length > 0).map((task, i) => (
            <div key={i} className="flex justify-between gap-4 py-2 leading-snug">
              <dt className="min-w-0 text-muted">{task.name}</dt>
              <dd className="flex max-w-[65%] flex-col items-end text-right font-extrabold">{namesOf(task.served) || copy.nobody}<Planned task={task} /></dd>
            </div>
          ))}
        </dl>
        <p className="border-t-2 border-line pt-3 text-lg font-bold">{copy.peopleTotal(servants(content).length)}</p>
      </Card>
      <Card title={copy.offering}><Facts facts={money} /></Card>
      {content.remarks && <Card title={copy.remarks}><p className="text-lg leading-snug whitespace-pre-line">{content.remarks}</p></Card>}
      {signer?.strokes && (
        <Card title={copy.signTitle}>
          <div className="mx-auto max-w-72 text-center">
            <SignatureImage strokes={signer.strokes} name={signer.name} className="w-full" />
            <p className="border-t-2 border-line pt-2 font-extrabold">{copy.signAs(signer.name, copy.posts[signer.post])}</p>
            <p className="text-muted">{whenText(report.signedAt!)}</p>
          </div>
        </Card>
      )}
      {report.role !== null && (status === 'menunggu' || report.role !== 'pencatat') && <Actions report={report} content={content} />}
    </div>
  )
}

const Facts = ({ facts }: { facts: [string, string][] }) => (
  <dl className="divide-y-2 divide-line">
    {facts.map(([label, value]) => (
      <div key={label} className="flex justify-between gap-4 py-2 leading-snug">
        <dt className="text-muted">{label}</dt>
        <dd className="text-right font-extrabold tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
)

function Actions({ report, content }: { report: ServiceReportDetail; content: ReportContent }) {
  const [sheet, setSheet] = useState<'sign' | 'adjust' | null>(null)
  const toast = useToast()
  const takeBack = useAction((api) => api.adjustServiceReport(report.service.id, report.version, ''))
  const waiting = report.status === 'menunggu'
  return (
    <SaveBar>
      <ErrorNote error={takeBack.error} className="mb-3" />
      <div className="grid grid-flow-col auto-cols-fr gap-3">
        {waiting && report.role !== 'pencatat' && <Button onClick={() => setSheet('sign')}>{copy.sign}</Button>}
        {waiting && report.mine ? (
          <Button tone="plain" disabled={takeBack.isPending} onClick={() => takeBack.mutate(undefined, { onSuccess: () => toast(copy.askedPlain) })}>{copy.edit}</Button>
        ) : (
          <Button tone="plain" onClick={() => setSheet('adjust')}>{waiting ? copy.adjust : copy.open}</Button>
        )}
      </div>
      {sheet === 'sign' && <SignSheet report={report} content={content} before={() => Promise.resolve(report.version)} onClose={() => setSheet(null)} />}
      {sheet === 'adjust' && <AdjustSheet report={report} onClose={() => setSheet(null)} />}
    </SaveBar>
  )
}
