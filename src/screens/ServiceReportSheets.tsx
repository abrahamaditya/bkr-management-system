// Lembar pilihan di isian laporan ibadah: kakak yang melayani, kelas, dan tugas tambahan.
import { X } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { NameField, SearchField, SheetBar } from '../components/form'
import { CalledName, Highlight, Searched } from '../components/Highlight'
import { Button, Chip, Dismiss, QUIET, Sheet } from '../components/ui'
import type { ReportClass, ReportTask, ServiceReportDetail } from '../data/api'
import { calledAs, matchesHelper } from '../domain/helper'
import { isCounting, namesOf } from '../domain/service-report'
import { text } from '../text/id'

const copy = text.serviceReport

export function PeopleSheet({ report, task, onClose, onSave, onRemove }: {
  report: ServiceReportDetail
  task: ReportTask
  onClose: () => void
  onSave: (served: ReportTask['served']) => void
  onRemove: (() => void) | null
}) {
  const form = useId()
  // Yang ada di jadwal dan yang sudah dipilih tampil di atas. Urutannya ditahan selama lembar ini terbuka.
  const [people] = useState(() => {
    const nicknames = new Map(report.people.map((person) => [person.id, person.nickname]))
    const near = [...task.served, ...task.planned].filter((person) => person.id !== null)
    const first = new Map(near.map((person) => [person.id!, person.name]))
    return [...first, ...report.people.filter((person) => !first.has(person.id)).map((person) => [person.id, person.name] as const)].map(([id, name]) => ({ id, name, nickname: nicknames.get(id) ?? null }))
  })
  const [picked, setPicked] = useState(() => task.served.flatMap((person) => person.id ?? []))
  const [others, setOthers] = useState(() => namesOf(task.served.filter((person) => person.id === null)))
  const [query, setQuery] = useState('')
  const shown = people.filter((person) => matchesHelper(person, query))
  const planned = new Set(task.planned.map((person) => person.id))
  return (
    <Sheet title={task.name} onClose={onClose}>
      {task.note && !isCounting(task) && <p className="text-muted">{task.note}</p>}
      <div className="mt-4"><SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} /></div>
      <fieldset className="mt-2 max-h-[40dvh] overflow-y-auto">
        <legend className="sr-only">{copy.choosePeople}</legend>
        {shown.length === 0 && <p className="py-6 text-center font-bold text-muted">{text.roster.picker.none}</p>}
        <Searched query={query}>{shown.map((person) => (
          <label key={person.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 py-1 ${picked.includes(person.id) ? 'bg-primary-soft' : ''}`}>
            <input
              type="checkbox"
              checked={picked.includes(person.id)}
              onChange={(event) => setPicked((now) => (event.target.checked ? [...now, person.id] : now.filter((id) => id !== person.id)))}
              className="checkbox"
            />
            <span className="min-w-0 leading-tight">
              <span className="block font-bold"><Highlight>{person.name}</Highlight></span>
              {calledAs(person) && <span className="block text-sm text-muted"><CalledName>{calledAs(person)!}</CalledName></span>}
              {planned.has(person.id) && <span className="block text-sm text-muted">{copy.planned(task.name)}</span>}
            </span>
          </label>
        ))}</Searched>
      </fieldset>
      <div className="mt-4">
        <NameField form={form} label={copy.otherNames} placeholder={text.examples.people} value={others} onValue={setOthers} hint={<p className="text-muted">{copy.otherNamesHint}</p>} />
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
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </SheetBar>
    </Sheet>
  )
}

/** LI-3: kelasnya mengikuti jadwal, dan jarang perlu diubah. */
export function ClassesSheet({ classes, onChange, onClose }: { classes: ReportClass[]; onChange: (classes: ReportClass[]) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [checked, setChecked] = useState(false)
  /** Kelas yang sudah ada isinya ditanyakan dulu sebelum dihapus. */
  const [asked, setAsked] = useState<number | null>(null)
  const clean = name.trim()
  const error = clean === '' ? copy.classNameMissing : classes.some((item) => item.name.toLowerCase() === clean.toLowerCase()) ? copy.classTwice : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (error) return
    onChange([...classes, { name: clean, kids: null, lesson: '', activity: '' }])
    setName('')
    setChecked(false)
  }
  function remove(index: number) {
    onChange(classes.filter((_, i) => i !== index))
    setAsked(null)
  }
  return (
    <Sheet title={copy.setClasses} onClose={onClose}>
      <ul className="mt-2 divide-y divide-line">
        {classes.map((item, index) => (
          <li key={index} className="py-1.5">
            <div className="flex min-h-12 items-center gap-3">
              <span className="min-w-0 flex-1 text-lg leading-tight font-bold">{item.name}</span>
              <button
                type="button"
                aria-label={copy.removeClass(item.name)}
                onClick={() => (item.kids || item.lesson.trim() || item.activity.trim() ? setAsked(index) : remove(index))}
                className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60"
              >
                <X size={20} strokeWidth={3} aria-hidden="true" />
              </button>
            </div>
            {asked === index && (
              <div role="alert" className="mb-2">
                <p className="leading-snug">{copy.removeClassBody}</p>
                <div className="mt-2 flex items-center gap-3">
                  <Button tone="danger" className="min-h-12 text-base" onClick={() => remove(index)}>{copy.removeClass(item.name)}</Button>
                  <Dismiss onClick={() => setAsked(null)}>{text.cancel}</Dismiss>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form noValidate onSubmit={submit} className="mt-4">
        <NameField label={copy.className} placeholder={text.examples.className} kind="hal" value={name} onValue={setName} error={checked ? error : null} />
        <button type="submit" className={`mt-3 ${QUIET}`}>{copy.addClass}</button>
      </form>
      <SheetBar error={null}>
        <Button onClick={onClose}>{copy.finish}</Button>
      </SheetBar>
    </Sheet>
  )
}

const OWN_SECTION = 'Lainnya'
export function AddTaskSheet({ sections, known, onClose, onAdd }: { sections: string[]; known: ReportTask[]; onClose: () => void; onAdd: (section: string, name: string) => void }) {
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
        <NameField label={copy.taskName} placeholder={text.examples.task} kind="hal" value={name} onValue={setName} error={checked ? error : null} />
        <div role="group" aria-label={copy.section}>
          <p className="mb-1.5 font-bold">{copy.section}</p>
          <div className="flex flex-wrap gap-2">
            {choices.map((item) => <Chip key={item} active={section === item} onClick={() => setSection(item)}>{item}</Chip>)}
          </div>
        </div>
        <SheetBar error={null}>
          <Button type="submit">{copy.choosePeople}</Button>
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
        </SheetBar>
      </form>
    </Sheet>
  )
}
