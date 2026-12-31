// Isian laporan ibadah (LI-1 sampai LI-7). Satu hal di setiap langkah, lalu diperiksa sebelum dikirim.
import { Check, ChevronRight, CloudOff, Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useSession } from '../auth/session'
import { useToast } from '../components/data'
import { Felt, type FeltName } from '../components/Felt'
import { ErrorNote, FIELD, Field, NameField, SaveBar } from '../components/form'
import { Button, Dismiss } from '../components/ui'
import { TINTS, type Tint } from '../config/menu'
import type { ReportClass, ReportContent, ReportTask, ServiceReportDetail } from '../data/api'
import { useAction, useNow } from '../data/provider'
import { useReportDraft } from '../data/service-report'
import { rupiah } from '../domain/payments'
import { isCounting, isReplaced, missingIn, namesOf, openingStep, REPORT_STEPS, servants, stepOf, totalKids, type Missing, type ReportStep } from '../domain/service-report'
import { dotted, formatClock, toInstant } from '../domain/time'
import { text } from '../text/id'
import { compareText, Planned, SignSheet, whoText } from './ServiceReportParts'
import { AddTaskSheet, ClassesSheet, PeopleSheet } from './ServiceReportSheets'

const copy = text.serviceReport
const LOOK: Record<ReportStep, { icon: FeltName; tint: Tint }> = {
  anak: { icon: 'kids', tint: 'blue' },
  pengajaran: { icon: 'book', tint: 'green' },
  pelayan: { icon: 'helper', tint: 'pink' },
  persembahan: { icon: 'offering', tint: 'amber' },
  periksa: { icon: 'clipboard', tint: 'purple' },
}
interface StepProps {
  report: ServiceReportDetail
  content: ReportContent
  change: ReturnType<typeof useReportDraft>['change']
  /** Yang masih kosong baru ditandai setelah langkahnya pernah dilewati. */
  checked: boolean
}

export function ReportForm({ report, aside }: { report: ServiceReportDetail; aside: ReactNode }) {
  const { content, offering, offeringKept, state, change, flush, reload } = useReportDraft(report)
  const now = useNow()
  const toast = useToast()
  const { service, role, team } = report
  const missing = missingIn(content, offering !== null || offeringKept)
  const [step, setStep] = useState(() => openingStep(content, missing))
  const [passed, setPassed] = useState<ReportStep[]>([])
  /** Dibuka dari Periksa dan Kirim, jadi tombolnya kembali ke sana. */
  const [fixing, setFixing] = useState(false)
  const [signing, setSigning] = useState(false)
  const send = useAction(async (api) => api.submitServiceReport(service.id, await flush()))

  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [step])
  function go(next: ReportStep, fix = false) {
    setPassed((now) => [...new Set([...now, step, ...(fix ? [next] : [])])])
    setFixing(fix)
    setStep(next)
  }

  const at = REPORT_STEPS.indexOf(step)
  const filled: Record<ReportStep, boolean> = {
    anak: !missing.some((item) => stepOf(item) === 'anak'),
    pengajaran: content.classes.length > 0 && content.classes.every((item) => item.lesson.trim() || item.activity.trim()),
    pelayan: content.tasks.every((task) => isCounting(task) || task.served.length > 0),
    persembahan: !missing.some((item) => stepOf(item) === 'persembahan'),
    periksa: false,
  }
  const lacking = (item: ReportStep) => passed.includes(item) && missing.some((each) => stepOf(each) === item)
  const started = now >= toInstant(service.date, service.time)
  const stopped = !started || send.isPending || state.type === 'conflict'
  const props: StepProps = { report, content, change, checked: passed.includes(step) }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
      <div>
        <Steps step={step} filled={filled} lacking={lacking} onStep={(next) => next !== step && go(next)} />
        <section aria-label={copy.steps.titles[step]} className="card mt-5 min-w-0 p-5 sm:p-7" style={{ background: TINTS[LOOK[step].tint][0] }}>
          <h2 ref={title} tabIndex={-1} className="text-2xl leading-tight outline-none">{copy.steps.titles[step]}</h2>
          {copy.steps.notes[step] && <p className="mt-1.5 leading-snug text-muted">{copy.steps.notes[step]}</p>}
          <div className="mt-5">
            {step === 'anak' && <Kids {...props} />}
            {step === 'pengajaran' && <Lessons {...props} />}
            {step === 'pelayan' && <People {...props} />}
            {step === 'persembahan' && <Money {...props} offering={offering} kept={offeringKept} />}
            {step === 'periksa' && <Review {...props} offering={offering} kept={offeringKept} missing={missing} onEdit={(next) => go(next, true)} />}
          </div>
        </section>

        <SaveBar>
          {state.type === 'conflict' ? (
            <div role="alert" className="mb-3 rounded-3xl bg-warn-soft px-4 py-3 text-warn">
              <p className="leading-snug font-bold">{copy.conflict(whoText(state.by))}</p>
              <button type="button" onClick={() => void reload()} className="min-h-11 font-bold underline">{copy.reload}</button>
            </div>
          ) : (
            <SaveNote state={state} />
          )}
          {step !== 'periksa' ? (
            <div className="flex items-center gap-3">
              {!fixing && at > 0 && <Dismiss onClick={() => go(REPORT_STEPS[at - 1]!)}>{copy.previous}</Dismiss>}
              <Button className="flex-1" onClick={() => go(fixing ? 'periksa' : REPORT_STEPS[at + 1]!)}>{fixing ? copy.finish : copy.next}</Button>
            </div>
          ) : missing.length > 0 ? (
            <Button className="w-full" onClick={() => go(stepOf(missing[0]!), true)}>{copy.fillMissing}</Button>
          ) : (
            <>
              {!started && <p className="mb-3 leading-snug font-bold text-muted">{copy.notStarted(dotted(service.time))}</p>}
              <ErrorNote error={send.error} className="mb-3" />
              <div className="grid gap-3 sm:grid-flow-col sm:auto-cols-fr">
                {role !== 'koordinator' && (
                  <Button disabled={stopped} onClick={() => send.mutate(undefined, { onSuccess: () => toast(copy.submitted) })}>
                    {team.some((person) => person.post === 'koordinator') ? copy.submitTo : copy.submit}
                  </Button>
                )}
                {role !== 'pencatat' && (
                  <Button tone={role === 'koordinator' ? 'primary' : 'plain'} disabled={stopped} onClick={() => setSigning(true)}>
                    {role === 'koordinator' ? copy.sign : copy.signSelf}
                  </Button>
                )}
              </div>
            </>
          )}
        </SaveBar>
      </div>
      <div className={`grid gap-5 ${step === 'periksa' ? '' : 'max-lg:hidden'}`}>{aside}</div>
      {signing && <SignSheet report={report} content={content} before={flush} onClose={() => setSigning(false)} />}
    </div>
  )
}

function Steps({ step, filled, lacking, onStep }: { step: ReportStep; filled: Record<ReportStep, boolean>; lacking: (step: ReportStep) => boolean; onStep: (step: ReportStep) => void }) {
  return (
    <nav aria-label={copy.steps.label} className="relative">
      <span aria-hidden="true" className="absolute top-[1.85rem] right-[10%] left-[10%] h-1 rounded-full bg-line" />
      <ol className="relative grid grid-cols-5">
        {REPORT_STEPS.map((item) => {
          const current = item === step
          const mark = filled[item] ? 'filled' : lacking(item) ? 'lacking' : null
          return (
            <li key={item} className="flex justify-center">
              <button
                type="button"
                aria-label={copy.steps.name(copy.steps.titles[item], mark)}
                aria-current={current ? 'step' : undefined}
                onClick={() => onStep(item)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl text-[0.8rem] leading-none font-bold whitespace-nowrap sm:text-base ${current ? 'text-ink' : 'text-muted hover:text-ink'}`}
              >
                <span className={`relative inline-flex size-15 items-center justify-center rounded-full border-2 bg-field ${current ? 'border-primary ring-2 ring-primary' : 'border-outline'}`}>
                  <Felt name={LOOK[item].icon} className="size-10" />
                  {mark && (
                    <span className={`absolute -right-1 -bottom-0.5 inline-flex size-6 items-center justify-center rounded-full ring-2 ring-sheet ${mark === 'filled' ? 'bg-success text-on-face' : 'bg-warn text-sheet'}`}>
                      {mark === 'filled' ? <Check size={15} strokeWidth={4.5} aria-hidden="true" /> : <span aria-hidden="true" className="font-display text-base leading-none">!</span>}
                    </span>
                  )}
                </span>
                {copy.steps.short[item]}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Belum ada kelas yang diisi, jadi jumlahnya belum bisa dibandingkan dengan absen. */
const uncounted = ({ classes }: ReportContent) => classes.every((item) => item.kids === null)
const comparison = (report: ServiceReportDetail, content: ReportContent) =>
  uncounted(content) ? copy.inApp(text.kids.count(report.service.present)) : compareText(totalKids(content), report.service.present)

/** LI-3 dan LI-4: semua yang dihitung, satu angka di setiap baris. */
function Kids({ report, content, change, checked }: StepProps) {
  const [sheet, setSheet] = useState(false)
  const { classes, companions, hall } = content
  const total = totalKids(content)
  return (
    <>
      {classes.length === 0 && <p className={`font-bold ${checked ? 'text-danger' : 'text-muted'}`}>{copy.noClasses}</p>}
      <div className="divide-y divide-line">
        {classes.map((item, index) => (
          <Count key={index} label={item.name} name={copy.kidsIn(item.name)} value={item.kids} missing={checked && item.kids === null} onValue={(kids) => change({ classes: replaceAt(classes, index, { kids }) })} />
        ))}
      </div>
      <button type="button" onClick={() => setSheet(true)} className="min-h-11 font-bold text-primary">{copy.setClasses}</button>
      <div className="mt-3 rounded-3xl bg-field px-5 py-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-lg font-bold">{copy.total}</span>
          <span className="font-display text-3xl leading-none font-bold tabular-nums">{total}</span>
        </p>
        <p className="mt-1 text-[0.95rem] leading-snug text-muted">{comparison(report, content)}</p>
      </div>
      <div className="mt-6 divide-y divide-line">
        <Count label={copy.companions} value={companions} missing={checked && companions === null} onValue={(value) => change({ companions: value })} />
        <Count label={copy.hall} hint={copy.hallHint} value={hall} onValue={(value) => change({ hall: value })} />
      </div>
      {sheet && <ClassesSheet classes={classes} onChange={(next) => change({ classes: next })} onClose={() => setSheet(false)} />}
    </>
  )
}
const replaceAt = <T,>(items: T[], index: number, next: Partial<T>) => items.map((item, i) => (i === index ? { ...item, ...next } : item))

function Count({ label, name = label, hint, value, missing = false, onValue }: { label: string; name?: string; hint?: string; value: number | null; missing?: boolean; onValue: (value: number | null) => void }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 leading-snug">
        <label htmlFor={id} className="block text-lg leading-tight font-bold">{label}</label>
        {(hint || missing) && <p id={`${id}-ket`} className={`mt-0.5 text-[0.95rem] ${missing ? 'font-bold text-danger' : 'text-muted'}`}>{missing ? copy.nobody : hint}</p>}
      </div>
      <input
        id={id}
        aria-label={name}
        aria-invalid={missing}
        aria-describedby={hint || missing ? `${id}-ket` : undefined}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder={text.examples.count}
        value={value ?? ''}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '')
          onValue(digits === '' ? null : Number(digits))
        }}
        className={`${FIELD} w-24! shrink-0 px-2! text-center font-display text-2xl! tabular-nums placeholder:font-sans placeholder:text-base`}
      />
    </div>
  )
}

function Lessons({ content: { classes }, change }: StepProps) {
  if (classes.length === 0) return <p className="font-bold text-muted">{copy.noClasses}</p>
  const write = (index: number, next: Partial<ReportClass>) => change({ classes: replaceAt(classes, index, next) })
  return (
    <div className="space-y-8">
      {classes.map((item, index) => (
        <section key={index} aria-label={item.name}>
          <h3 className="mb-3 text-xl leading-tight">{item.name}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Line label={copy.lesson} example={text.examples.lesson} name={copy.lessonIn(item.name)} value={item.lesson} onValue={(lesson) => write(index, { lesson })} />
            <Line label={copy.activity} example={text.examples.activity} name={copy.activityIn(item.name)} value={item.activity} onValue={(activity) => write(index, { activity })} />
          </div>
        </section>
      ))}
    </div>
  )
}
const Line = ({ label, example, name, value, onValue }: { label: string; example: string; name: string; value: string; onValue: (value: string) => void }) => (
  <Field label={label}>
    {(props) => <input {...props} aria-label={name} placeholder={example} autoComplete="off" maxLength={300} value={value} onChange={(event) => onValue(event.target.value)} className={FIELD} />}
  </Field>
)

/** LI-2: terisi dari jadwal. Kakak hanya mengganti yang berubah. */
function People({ report, content, change }: StepProps) {
  const [sheet, setSheet] = useState<number | 'add' | null>(null)
  const { tasks } = content
  const sections = [...new Set(tasks.filter((task) => !isCounting(task)).map((task) => task.section))]
  return (
    <>
      <div className="grid gap-6">
        {sections.map((section) => (
          <section key={section} aria-label={section}>
            <h3 className="mb-1 text-lg leading-tight">{section}</h3>
            <ul className="grid gap-x-10 sm:grid-cols-2">
              {tasks.map((task, index) =>
                task.section === section && !isCounting(task) ? (
                  <li key={index} className="grid border-b border-line"><TaskButton task={task} onClick={() => setSheet(index)} /></li>
                ) : null,
              )}
            </ul>
          </section>
        ))}
      </div>
      <button type="button" onClick={() => setSheet('add')} className="mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-primary">
        <Plus size={20} strokeWidth={3.2} aria-hidden="true" />
        {copy.addTask}
      </button>
      {typeof sheet === 'number' && (
        <PeopleSheet
          report={report}
          task={tasks[sheet]!}
          onClose={() => setSheet(null)}
          onSave={(served) => change({ tasks: replaceAt(tasks, sheet, { served }) })}
          onRemove={tasks[sheet]!.planned.length > 0 ? null : () => change({ tasks: tasks.filter((_, i) => i !== sheet) })}
        />
      )}
      {sheet === 'add' && (
        <AddTaskSheet
          sections={sections}
          known={tasks}
          onClose={() => setSheet(null)}
          onAdd={(section, name) => {
            // Ditaruh di akhir bagiannya, lalu langsung memilih kakaknya.
            const last = tasks.findLastIndex((task) => task.section === section)
            const index = last < 0 ? tasks.length : last + 1
            change({ tasks: tasks.toSpliced(index, 0, { section, name, note: null, planned: [], served: [] }) })
            setSheet(index)
          }}
        />
      )}
    </>
  )
}

/** Satu tugas dengan nama yang benar-benar melayani. Pergantiannya langsung terlihat. */
const TaskButton = ({ task, onClick }: { task: ReportTask; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex min-h-13 w-full items-center gap-3 rounded-xl py-2 text-left leading-snug hover:bg-field">
    <span className="w-[40%] shrink-0 text-muted">{task.name}</span>
    <span className="min-w-0 flex-1">
      <span className={`block font-bold ${task.served.length > 0 ? '' : 'text-primary'}`}>{namesOf(task.served) || copy.choosePeople}</span>
      <Planned task={task} />
    </span>
    <Arrow />
  </button>
)
const Arrow = () => <ChevronRight size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />

/** LI-6 dan LI-12. */
function Money({ report, content, change, checked, offering, kept }: StepProps & { offering: number | null; kept: boolean }) {
  const [open, setOpen] = useState(false)
  const { tasks, receiver } = content
  const index = tasks.findIndex(isCounting)
  const counters = tasks[index]?.served ?? []
  return (
    <div className="max-w-xl space-y-6">
      <Offering visible={useSession().role === 'superadmin'} value={offering} kept={kept} error={checked && offering === null && !kept ? copy.amountMissing : null} onValue={(amount) => change({}, amount)} />
      {index >= 0 && (
        <Field label={copy.counters} error={checked && counters.length === 0 ? copy.amountMissing : null}>
          {(props) => (
            <button {...props} type="button" aria-label={`${copy.counters}: ${namesOf(counters) || copy.choosePeople}`} onClick={() => setOpen(true)} className={`${FIELD} flex items-center gap-3 py-2 text-left leading-snug`}>
              <span className={`min-w-0 flex-1 ${counters.length > 0 ? '' : 'text-primary'}`}>{namesOf(counters) || copy.choosePeople}</span>
              <Arrow />
            </button>
          )}
        </Field>
      )}
      <NameField label={copy.receiver} placeholder={text.examples.helper} value={receiver} onValue={(value) => change({ receiver: value })} hint={<p className="text-muted">{copy.receiverHint}</p>} />
      {open && <PeopleSheet report={report} task={tasks[index]!} onClose={() => setOpen(false)} onSave={(served) => change({ tasks: replaceAt(tasks, index, { served }) })} onRemove={null} />}
    </div>
  )
}

/** LI-12: Penggerak dan Pencatat Laporan tidak melihat lagi jumlah yang sudah tersimpan, tetapi bisa mengetik ulang. */
function Offering({ visible, value, kept, error, onValue }: { visible: boolean; value: number | null; kept: boolean; error: string | null; onValue: (value: number | null) => void }) {
  const [typing, setTyping] = useState(value !== null || !kept)
  if (!typing)
    return (
      <div>
        <p className="font-bold">{copy.amount}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="text-lg leading-snug">{copy.amountKept}</p>
          <button type="button" onClick={() => setTyping(true)} className="min-h-11 font-bold text-primary">{copy.retype}</button>
        </div>
      </div>
    )
  return (
    <Field label={copy.amount} error={error} hint={!visible && <p className="leading-snug text-muted">{copy.amountHint}</p>}>
      {(props) => (
        <span className={`flex items-center gap-2 focus-within:border-primary ${FIELD} ${props['aria-invalid'] ? 'border-danger!' : ''}`}>
          <span aria-hidden="true" className="font-display text-xl font-bold text-muted">Rp</span>
          <input
            {...props}
            inputMode="numeric"
            autoComplete="off"
            maxLength={15}
            placeholder={text.examples.amount}
            value={value?.toLocaleString('id-ID') ?? ''}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, 11)
              onValue(digits === '' ? null : Number(digits))
            }}
            className="min-h-12 w-full min-w-0 flex-1 bg-transparent font-display text-2xl font-bold tabular-nums outline-none placeholder:font-sans placeholder:text-lg"
          />
        </span>
      )}
    </Field>
  )
}

/** Semua isian dalam satu layar. Yang wajib dan masih kosong berwarna merah di tempatnya. */
function Review({ report, content, change, offering, kept, missing, onEdit }: StepProps & { offering: number | null; kept: boolean; missing: Missing[]; onEdit: (step: ReportStep) => void }) {
  const { classes, companions, hall, tasks, receiver, remarks } = content
  const total = totalKids(content)
  const served = tasks.filter((task) => !isCounting(task))
  const empty = served.filter((task) => task.served.length === 0)
  const counters = tasks.filter(isCounting).flatMap((task) => task.served)
  const helpers = servants(content)
  return (
    <>
      <div className="-mt-3 divide-y divide-line border-b border-line">
        <Block step="anak" onEdit={onEdit}>
          {classes.length === 0 && <p className="font-bold text-danger">{copy.noClasses}</p>}
          <Facts facts={[...classes.map((item): Fact => [item.name, item.kids]), [copy.total, uncounted(content) ? null : total], [copy.companions, companions], [copy.hall, hall ?? copy.noReceiver]]} />
          <p className="mt-1 text-[0.95rem] leading-snug text-muted">{comparison(report, content)}</p>
        </Block>
        <Block step="pengajaran" onEdit={onEdit}>
          <Facts facts={classes.map((item) => [item.name, [item.lesson, item.activity].map((each) => each.trim()).filter(Boolean).join(', ') || copy.noReceiver])} />
        </Block>
        <Block step="pelayan" onEdit={onEdit}>
          <p className="leading-snug font-bold">{copy.peopleTotal(helpers.length)}</p>
          {helpers.length > 0 && <p className="leading-snug">{namesOf(helpers)}</p>}
          {served.filter(isReplaced).map((task) => (
            <div key={task.name} className="mt-2 leading-snug"><span className="text-muted">{task.name}</span> <span className="font-bold">{namesOf(task.served) || copy.nobody}</span><Planned task={task} /></div>
          ))}
          {empty.length > 0 && <p className="mt-2 leading-snug text-muted">{copy.emptyTasks(empty.map((task) => task.name))}</p>}
        </Block>
        <Block step="persembahan" onEdit={onEdit}>
          <Facts facts={[[copy.amount, offering !== null ? rupiah(offering) : kept ? copy.amountKept : null], [copy.counters, namesOf(counters) || null], [copy.receiver, receiver.trim() || copy.noReceiver]]} />
        </Block>
      </div>
      {missing.length === 0 && (
        <div className="mt-6">
          <Field label={copy.remarks} hint={<p className="text-muted">{copy.remarksHint}</p>}>
            {(props) => <textarea {...props} rows={3} placeholder={text.examples.remarks} value={remarks} onChange={(event) => change({ remarks: event.target.value })} className={`${FIELD} py-3`} />}
          </Field>
        </div>
      )}
    </>
  )
}
function Block({ step, onEdit, children }: { step: ReportStep; onEdit: (step: ReportStep) => void; children: ReactNode }) {
  const title = copy.steps.titles[step]
  return (
    <section aria-label={title} className="py-5">
      <div className="mb-1.5 flex items-center gap-3">
        <Felt name={LOOK[step].icon} className="size-9" />
        <h3 className="min-w-0 flex-1 text-lg leading-tight">{title}</h3>
        <button type="button" aria-label={copy.steps.change(title)} onClick={() => onEdit(step)} className="-my-2 min-h-11 px-2 font-bold text-primary">{text.edit}</button>
      </div>
      {children}
    </section>
  )
}
/** null: wajib, tetapi belum diisi. */
type Fact = [string, string | number | null]
const Facts = ({ facts }: { facts: Fact[] }) => (
  <dl>
    {facts.map(([label, value]) => (
      <div key={label} className="flex justify-between gap-4 py-1 leading-snug">
        <dt className="shrink-0 text-muted">{label}</dt>
        <dd className={`min-w-0 text-right font-bold tabular-nums ${value === null ? 'text-danger' : ''}`}>{value ?? copy.nobody}</dd>
      </div>
    ))}
  </dl>
)

const SaveNote = ({ state }: { state: ReturnType<typeof useReportDraft>['state'] }) => (
  <div aria-live="polite" className="mb-2 text-center text-[0.95rem] leading-snug font-bold text-muted empty:mb-0">
    {state.type === 'saving' && copy.saving}
    {state.type === 'saved' && copy.savedAt(formatClock(state.at))}
    {state.type === 'failed' &&
      (state.error.code === 'offline' || state.error.code === 'unknown' ? (
        <span className="flex items-start gap-2 text-left text-warn">
          <CloudOff size={20} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 shrink-0" />
          {copy.unsaved}
        </span>
      ) : (
        <span className="text-danger">{text.errors[state.error.code]}</span>
      ))}
  </div>
)
