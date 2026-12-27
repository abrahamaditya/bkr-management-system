// Isian laporan ibadah (LI-1 sampai LI-7).
import { CloudOff, Pencil, Plus, Send, X } from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useToast } from '../components/data'
import { ErrorNote, FIELD, Field, NameField, SaveBar, SearchField, SheetBar } from '../components/form'
import { Button, Chip, Sheet } from '../components/ui'
import type { ReportClass, ReportTask, ServiceReportDetail } from '../data/api'
import { useAction, useNow } from '../data/provider'
import { useSession } from '../auth/session'
import { useReportDraft } from '../data/service-report'
import { isCounting, missingIn, namesOf, servants, totalKids, type Missing } from '../domain/service-report'
import { dotted, formatClock, toInstant } from '../domain/time'
import { text } from '../text/id'
import { Card, compareText, Planned, SignSheet, whoText } from './ServiceReportParts'

const copy = text.serviceReport

export function ReportForm({ report }: { report: ServiceReportDetail }) {
  const { content, offering, offeringKept, state, change, flush, reload } = useReportDraft(report)
  const now = useNow()
  const toast = useToast()
  const [checked, setChecked] = useState(false)
  /** Daftar yang belum diisi ditutup begitu mulai mengetik, supaya tidak menutupi kolomnya di HP. */
  const [listed, setListed] = useState(false)
  const [signing, setSigning] = useState(false)
  const [sheet, setSheet] = useState<{ type: 'task'; index: number } | { type: 'addTask' } | { type: 'addClass' } | { type: 'removeClass'; index: number } | null>(null)
  const { service, role } = report
  const seesOffering = useSession().role === 'superadmin'
  const missing = missingIn(content, offering !== null || offeringKept)
  const missingKid = (item: ReportClass) => checked && item.kids === null
  const started = now >= toInstant(service.date, service.time)
  const send = useAction(async (api) => api.submitServiceReport(service.id, await flush()))
  const sections = [...new Set(content.tasks.filter((task) => !isCounting(task)).map((task) => task.section))]
  const counting = content.tasks.findIndex(isCounting)
  const total = totalKids(content)
  const setClass = (index: number, next: Partial<ReportClass>) => change({ classes: content.classes.map((item, i) => (i === index ? { ...item, ...next } : item)) })
  const setTask = (index: number, next: Partial<ReportTask>) => change({ tasks: content.tasks.map((item, i) => (i === index ? { ...item, ...next } : item)) })
  const removeClass = (index: number) => change({ classes: content.classes.filter((_, i) => i !== index) })

  /** Memeriksa isinya dulu. Yang belum lengkap disebut satu per satu di atas tombolnya. */
  function ready() {
    setChecked(true)
    setListed(true)
    return missing.length === 0 && !send.isPending
  }
  const canSign = role !== 'pencatat'
  const signButton = (
    <Button tone={role === 'koordinator' ? 'primary' : 'plain'} disabled={!started || state.type === 'conflict'} onClick={() => ready() && setSigning(true)}>
      {copy.sign}
    </Button>
  )

  return (
    <div className="grid gap-4" onFocus={(event) => event.target.matches('input, textarea') && setListed(false)}>
      <Card title={copy.kids}>
        {content.classes.length === 0 && <p className={`font-bold ${checked ? 'text-danger' : 'text-muted'}`}>{copy.noClasses}</p>}
        <ul className="grid gap-3">
          {content.classes.map((item, index) => (
            <li key={index} className="rounded-2xl bg-canvas p-3">
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 text-lg leading-tight">{item.name}</h3>
                <NumberBox label={copy.kidsIn(item.name)} value={item.kids} invalid={missingKid(item)} onValue={(kids) => setClass(index, { kids })} className="w-24! shrink-0 px-2! text-center font-display text-2xl! font-bold" />
                <button
                  type="button"
                  aria-label={copy.removeClass(item.name)}
                  onClick={() => (item.kids || item.lesson.trim() || item.activity.trim() ? setSheet({ type: 'removeClass', index }) : removeClass(index))}
                  className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60"
                >
                  <X size={20} strokeWidth={3} aria-hidden="true" />
                </button>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <PlainBox label={copy.lesson} full={copy.lessonIn(item.name)} value={item.lesson} onValue={(lesson) => setClass(index, { lesson })} />
                <PlainBox label={copy.activity} full={copy.activityIn(item.name)} value={item.activity} onValue={(activity) => setClass(index, { activity })} />
              </div>
            </li>
          ))}
        </ul>
        <AddButton onClick={() => setSheet({ type: 'addClass' })}>{copy.addClass}</AddButton>
        <div className="mt-3 border-t-2 border-line pt-3">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-lg font-bold">{copy.total}</span>
            <span className="font-display text-3xl leading-none font-bold tabular-nums">{total}</span>
          </p>
          <p className="mt-1 leading-snug text-muted">{content.classes.every((item) => item.kids === null) ? copy.inApp(text.kids.count(service.present)) : compareText(total, service.present)}</p>
        </div>
      </Card>

      <Card title={copy.others}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={copy.companions} error={checked && content.companions === null ? copy.amountMissing : null}>
            {(props) => <NumberBox {...props} value={content.companions} onValue={(companions) => change({ companions })} />}
          </Field>
          <Field label={copy.hall} hint={<p className="leading-snug text-muted">{copy.hallHint}</p>}>
            {(props) => <NumberBox {...props} value={content.hall} onValue={(hall) => change({ hall })} />}
          </Field>
        </div>
      </Card>

      <Card title={copy.people} note={copy.peopleHint}>
        <div className="grid gap-4">
          {sections.map((section) => (
            <section key={section} aria-label={section}>
              <h3 className="mb-1.5 text-base text-muted">{section}</h3>
              <ul className="grid gap-2 sm:grid-cols-2">
                {content.tasks.map((task, index) =>
                  task.section === section && !isCounting(task) ? (
                    <li key={index} className="grid">
                      <TaskButton task={task} onClick={() => setSheet({ type: 'task', index })} />
                    </li>
                  ) : null,
                )}
              </ul>
            </section>
          ))}
        </div>
        <AddButton onClick={() => setSheet({ type: 'addTask' })}>{copy.addTask}</AddButton>
        <p className="mt-3 border-t-2 border-line pt-3 text-lg font-bold">{copy.peopleTotal(servants(content).length)}</p>
      </Card>

      <Card title={copy.offering}>
        <div className="grid gap-4">
          <Offering
            visible={seesOffering}
            value={offering}
            kept={offeringKept}
            error={checked && offering === null && !offeringKept ? copy.amountMissing : null}
            onValue={(amount) => change({}, amount)}
          />
          {counting >= 0 && (
            <div>
              <p className="mb-1.5 font-bold">{copy.counters}</p>
              <TaskButton task={content.tasks[counting]!} named={false} invalid={checked && content.tasks[counting]!.served.length === 0} onClick={() => setSheet({ type: 'task', index: counting })} />
            </div>
          )}
          <NameField label={copy.receiver} value={content.receiver} onValue={(receiver) => change({ receiver })} hint={<p className="text-muted">{copy.receiverHint}</p>} />
        </div>
      </Card>

      <Card title={copy.remarks} note={copy.remarksHint}>
        <textarea aria-label={copy.remarks} rows={3} value={content.remarks} onChange={(event) => change({ remarks: event.target.value })} className={`${FIELD} py-3`} />
      </Card>

      <SaveBar>
        {state.type === 'conflict' ? (
          <div role="alert" className="mb-3 rounded-2xl bg-warn-soft px-4 py-3 text-warn">
            <p className="leading-snug font-bold">{copy.conflict(whoText(state.by))}</p>
            <button type="button" onClick={() => void reload()} className="min-h-11 font-extrabold underline">{copy.reload}</button>
          </div>
        ) : (
          <SaveNote state={state} />
        )}
        {!started && <p className="mb-3 leading-snug font-bold text-muted">{copy.notStarted(dotted(service.time))}</p>}
        <div role="alert">{listed && missing.length > 0 && <MissingList missing={missing} />}</div>
        <ErrorNote error={send.error} className="mb-3" />
        <div className="grid grid-flow-col auto-cols-fr gap-3">
          {role === 'koordinator' ? signButton : (
            <>
              <Button disabled={!started || send.isPending || state.type === 'conflict'} onClick={() => ready() && send.mutate(undefined, { onSuccess: () => toast(copy.submitted) })}>
                <Send size={20} strokeWidth={2.8} aria-hidden="true" className="max-sm:hidden" />
                {copy.submit}
              </Button>
              {canSign && signButton}
            </>
          )}
        </div>
      </SaveBar>

      {signing && <SignSheet report={report} content={content} before={flush} onClose={() => setSigning(false)} />}
      {sheet?.type === 'task' && (
        <PeopleSheet
          report={report}
          task={content.tasks[sheet.index]!}
          onClose={() => setSheet(null)}
          onSave={(served) => setTask(sheet.index, { served })}
          onRemove={isCounting(content.tasks[sheet.index]!) || content.tasks[sheet.index]!.planned.length > 0 ? null : () => change({ tasks: content.tasks.filter((_, i) => i !== sheet.index) })}
        />
      )}
      {sheet?.type === 'addTask' && (
        <AddTaskSheet
          sections={sections}
          known={content.tasks}
          onClose={() => setSheet(null)}
          onAdd={(section, name) => {
            // Ditaruh di akhir bagiannya, lalu langsung memilih kakaknya.
            const last = content.tasks.findLastIndex((task) => task.section === section)
            const index = last < 0 ? content.tasks.length : last + 1
            change({ tasks: content.tasks.toSpliced(index, 0, { section, name, note: null, planned: [], served: [] }) })
            setSheet({ type: 'task', index })
          }}
        />
      )}
      {sheet?.type === 'addClass' && (
        <AddClassSheet
          known={content.classes}
          onClose={() => setSheet(null)}
          onAdd={(name) => {
            change({ classes: [...content.classes, { name, kids: null, lesson: '', activity: '' }] })
            setSheet(null)
          }}
        />
      )}
      {sheet?.type === 'removeClass' && content.classes[sheet.index] && (
        <Sheet title={copy.removeClassTitle(content.classes[sheet.index]!.name)} onClose={() => setSheet(null)}>
          <p className="mt-2 text-lg">{copy.removeClassBody}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              tone="danger"
              onClick={() => {
                removeClass(sheet.index)
                setSheet(null)
              }}
            >
              {copy.removeClass(content.classes[sheet.index]!.name)}
            </Button>
            <Button tone="plain" onClick={() => setSheet(null)}>{text.cancel}</Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

const SaveNote = ({ state }: { state: ReturnType<typeof useReportDraft>['state'] }) => (
  <div aria-live="polite" className="mb-2 leading-snug font-bold text-muted empty:mb-0">
    {state.type === 'saving' && copy.saving}
    {state.type === 'saved' && copy.savedAt(formatClock(state.at))}
    {state.type === 'failed' &&
      (state.error.code === 'offline' || state.error.code === 'unknown' ? (
        <span className="flex items-start gap-2 text-warn">
          <CloudOff size={20} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 shrink-0" />
          {copy.unsaved}
        </span>
      ) : (
        <span className="text-danger">{text.errors[state.error.code]}</span>
      ))}
  </div>
)

const missingText = ({ type, name }: Missing) => (type === 'kids' ? copy.missing.kids(name!) : copy.missing[type])
const MissingList = ({ missing }: { missing: Missing[] }) => (
  <div className="mb-3 max-h-[30dvh] overflow-y-auto rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">
    <p>{copy.missingTitle}</p>
    <ul className="list-disc pl-5">
      {missing.map((item) => <li key={missingText(item)}>{missingText(item)}</li>)}
    </ul>
  </div>
)

const AddButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold text-primary">
    <Plus size={20} strokeWidth={3.2} aria-hidden="true" />
    {children}
  </button>
)

type BoxProps = { label?: string; value: number | null; invalid?: boolean; onValue: (value: number | null) => void; className?: string }
const NumberBox = ({ label, value, invalid, onValue, className = '', ...props }: BoxProps) => (
  <input
    aria-label={label}
    aria-invalid={invalid}
    {...props}
    inputMode="numeric"
    autoComplete="off"
    maxLength={4}
    value={value ?? ''}
    onFocus={(event) => event.target.select()}
    onChange={(event) => {
      const digits = event.target.value.replace(/\D/g, '')
      onValue(digits === '' ? null : Number(digits))
    }}
    className={`${FIELD} tabular-nums ${className}`}
  />
)
/** Labelnya cukup di dalam kolom, karena nama kelasnya sudah terbaca di atasnya. */
const PlainBox = ({ label, full, value, onValue }: { label: string; full: string; value: string; onValue: (value: string) => void }) => {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-sm font-bold text-muted">{label}</label>
      <input id={id} aria-label={full} autoComplete="off" maxLength={300} value={value} onChange={(event) => onValue(event.target.value)} className={`${FIELD} min-h-11! text-base!`} />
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
            value={value?.toLocaleString('id-ID') ?? ''}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, 11)
              onValue(digits === '' ? null : Number(digits))
            }}
            className="min-h-12 w-full min-w-0 flex-1 bg-transparent font-display text-2xl font-bold tabular-nums outline-none"
          />
        </span>
      )}
    </Field>
  )
}

/** Satu tugas dengan nama yang benar-benar melayani. Pergantiannya langsung terlihat. */
function TaskButton({ task, named = true, invalid = false, onClick }: { task: ReportTask; named?: boolean; invalid?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-13 w-full items-center gap-3 rounded-2xl border-2 bg-canvas px-3 py-2 text-left hover:border-primary/50 ${invalid ? 'border-danger' : 'border-transparent'}`}>
      <span className="min-w-0 flex-1 leading-snug">
        {named && <span className="block text-[0.95rem] text-muted">{task.name}</span>}
        <span className={`block font-extrabold ${task.served.length === 0 ? 'text-muted' : ''}`}>{namesOf(task.served) || copy.nobody}</span>
        <Planned task={task} />
      </span>
      <Pencil size={18} strokeWidth={2.8} aria-hidden="true" className="shrink-0 text-muted" />
    </button>
  )
}
function PeopleSheet({ report, task, onClose, onSave, onRemove }: {
  report: ServiceReportDetail
  task: ReportTask
  onClose: () => void
  onSave: (served: ReportTask['served']) => void
  onRemove: (() => void) | null
}) {
  const form = useId()
  // Yang ada di jadwal dan yang sudah dipilih tampil di atas. Urutannya ditahan selama lembar ini terbuka.
  const [people] = useState(() => {
    const near = [...task.served, ...task.planned].filter((person) => person.id !== null)
    const first = new Map(near.map((person) => [person.id!, person.name]))
    return [...first, ...report.people.filter((person) => !first.has(person.id)).map((person) => [person.id, person.name] as const)].map(([id, name]) => ({ id, name }))
  })
  const [picked, setPicked] = useState(() => task.served.flatMap((person) => person.id ?? []))
  const [others, setOthers] = useState(() => namesOf(task.served.filter((person) => person.id === null)))
  const [query, setQuery] = useState('')
  const shown = people.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase()))
  const planned = new Set(task.planned.map((person) => person.id))
  return (
    <Sheet title={task.name} onClose={onClose}>
      {task.note && !isCounting(task) && <p className="text-muted">{task.note}</p>}
      <div className="mt-4"><SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} /></div>
      <fieldset className="mt-2 max-h-[40dvh] overflow-y-auto">
        <legend className="sr-only">{copy.choosePeople}</legend>
        {shown.length === 0 && <p className="py-6 text-center font-bold text-muted">{text.roster.picker.none}</p>}
        {shown.map((person) => (
          <label key={person.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 py-1 ${picked.includes(person.id) ? 'bg-primary-soft' : ''}`}>
            <input
              type="checkbox"
              checked={picked.includes(person.id)}
              onChange={(event) => setPicked((now) => (event.target.checked ? [...now, person.id] : now.filter((id) => id !== person.id)))}
              className="size-6 shrink-0 accent-primary"
            />
            <span className="min-w-0 leading-tight">
              <span className="block font-extrabold">{person.name}</span>
              {planned.has(person.id) && <span className="block text-sm text-muted">{copy.planned(task.name)}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-4">
        <NameField form={form} label={copy.otherNames} value={others} onValue={setOthers} hint={<p className="text-muted">{copy.otherNamesHint}</p>} />
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={() => {
            onRemove()
            onClose()
          }}
          className="mt-2 min-h-11 font-bold text-danger"
        >
          {copy.removeTask}
        </button>
      )}
      <form
        id={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          const nameOf = new Map(people.map((person) => [person.id, person.name]))
          onSave([
            ...picked.map((id) => ({ id, name: nameOf.get(id)! })),
            ...others.split(',').map((name) => name.trim()).filter(Boolean).map((name) => ({ id: null, name })),
          ])
          onClose()
        }}
      />
      <SheetBar error={null}>
        <Button type="submit" form={form}>{text.save}</Button>
        <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
      </SheetBar>
    </Sheet>
  )
}

function AddClassSheet({ known, onClose, onAdd }: { known: ReportClass[]; onClose: () => void; onAdd: (name: string) => void }) {
  const [name, setName] = useState('')
  const [checked, setChecked] = useState(false)
  const clean = name.trim()
  const error = clean === '' ? copy.classNameMissing : known.some((item) => item.name.toLowerCase() === clean.toLowerCase()) ? copy.classTwice : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (!error) onAdd(clean)
  }
  return (
    <Sheet title={copy.addClassTitle} onClose={onClose}>
      <form noValidate onSubmit={submit} className="mt-4">
        <NameField label={copy.className} kind="hal" value={name} onValue={setName} error={checked ? error : null} />
        <SheetBar error={null}>
          <Button type="submit">{copy.addClass}</Button>
          <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
        </SheetBar>
      </form>
    </Sheet>
  )
}

const OWN_SECTION = 'Lainnya'
function AddTaskSheet({ sections, known, onClose, onAdd }: { sections: string[]; known: ReportTask[]; onClose: () => void; onAdd: (section: string, name: string) => void }) {
  const choices = [...new Set([...sections, OWN_SECTION])]
  const [section, setSection] = useState(choices[0]!)
  const [name, setName] = useState('')
  const [checked, setChecked] = useState(false)
  const clean = name.trim()
  const error = clean === '' ? copy.taskNameMissing : known.some((item) => item.name.toLowerCase() === clean.toLowerCase()) ? copy.taskTwice : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (!error) onAdd(section, clean)
  }
  return (
    <Sheet title={copy.addTaskTitle} onClose={onClose}>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <NameField label={copy.taskName} kind="hal" value={name} onValue={setName} error={checked ? error : null} />
        <div role="group" aria-label={copy.section}>
          <p className="mb-1.5 font-bold">{copy.section}</p>
          <div className="flex flex-wrap gap-2">
            {choices.map((item) => <Chip key={item} active={section === item} onClick={() => setSection(item)}>{item}</Chip>)}
          </div>
        </div>
        <SheetBar error={null}>
          <Button type="submit">{copy.choosePeople}</Button>
          <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
        </SheetBar>
      </form>
    </Sheet>
  )
}
