import { CalendarPlus, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, FIELD, Field, NameField, NameInput, SubHeader, TextField } from '../components/form'
import { Frame } from '../components/Frame'
import { DateField, Select, TimeField } from '../components/picker'
import { Rows } from '../components/rows'
import { Button, Chip, Dismiss, QUIET, Sheet } from '../components/ui'
import type { Roster, RosterBlock, RosterRow } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useHelpers, useRoster } from '../data/roster'
import { addDays, shiftMonth } from '../domain/calendar'
import { DUTIES, optionsWith, TEAMS } from '../domain/helper'
import { sectionsOf } from '../domain/roster'
import { dotted, formatLongDate } from '../domain/time'
import { text } from '../text/id'

type Open =
  | { type: 'block'; block: RosterBlock | null }
  | { type: 'row'; block: RosterBlock; row: RosterRow | null }
  | { type: 'special' }
  | { type: 'remove-special' }

export function RosterFormat() {
  const { today } = useData()
  const [params] = useSearchParams()
  const special = /^\d{4}-\d{2}-\d{2}$/.test(params.get('tanggal') ?? '') ? params.get('tanggal') : null
  const query = useRoster((special ?? today).slice(0, 7))
  return <Loaded page query={query}>{(roster) => <Format key={special} roster={roster} special={special} />}</Loaded>
}

function Format({ roster, special }: { roster: Roster; special: string | null }) {
  const [open, setOpen] = useState<Open | null>(null)
  const day = special === null ? null : roster.days.find((item) => item.day === special && item.special)
  // Hari khususnya baru saja dihapus, atau tautannya sudah lama.
  if (day === undefined) return <Navigate to={`/jadwal?bulan=${special!.slice(0, 7)}`} replace />
  const blocks = roster.blocks.filter((block) => block.specialDate === special && !block.removed)
  const name = day?.title ?? text.roster.special
  const close = () => setOpen(null)
  return (
    <Frame
      head={
        <SubHeader title={day ? text.roster.format.titleFor(name) : text.roster.format.title} fallback="/jadwal">
          {special && <p className="text-muted">{text.roster.format.bodyFor(formatLongDate(special))}</p>}
        </SubHeader>
      }
    >
      <Rows>
        {blocks.map((block) => (
          <li key={block.id}>
            <Block block={block} onEdit={() => setOpen({ type: 'block', block })} onRow={(row) => setOpen({ type: 'row', block, row })} />
          </li>
        ))}
      </Rows>
      <div className="mt-5 grid gap-3 sm:flex sm:flex-wrap">
        <Button onClick={() => setOpen({ type: 'block', block: null })}>
          <Plus size={22} strokeWidth={3.2} aria-hidden="true" />
          {text.roster.format.addService}
        </Button>
        {special ? (
          <button
            type="button"
            onClick={() => setOpen({ type: 'remove-special' })}
            className="flex min-h-12 items-center justify-center gap-2 rounded-full px-5 font-bold text-danger hover:bg-danger-soft"
          >
            <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
            {text.roster.removeSpecial(name)}
          </button>
        ) : (
          <Button tone="plain" onClick={() => setOpen({ type: 'special' })}>
            <CalendarPlus size={22} strokeWidth={2.8} aria-hidden="true" />
            {text.roster.addSpecial}
          </Button>
        )}
      </div>
      {open?.type === 'block' && <BlockSheet block={open.block} blocks={blocks} special={special} onClose={close} />}
      {open?.type === 'row' && <RowSheet block={open.block} row={open.row} blocks={blocks} onClose={close} />}
      {open?.type === 'special' && <SpecialSheet onClose={close} />}
      {open?.type === 'remove-special' && <RemoveSpecial day={special!} name={name} onClose={close} />}
    </Frame>
  )
}

function Block({ block, onEdit, onRow }: { block: RosterBlock; onEdit: () => void; onRow: (row: RosterRow | null) => void }) {
  const move = useAction((api, input: { id: string; up: boolean }) => api.moveRow(input.id, input.up))
  const rows = block.rows.filter((row) => !row.removed)
  return (
    <details className="group">
      <summary className="flex -mx-2 min-h-18 cursor-pointer list-none items-center gap-3 rounded-3xl px-2 py-2.5 hover:bg-tile [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block row-title">{text.roster.serviceAt(block.name, dotted(block.time))}</span>
          <span className="block text-[0.95rem] leading-snug text-muted">{[text.roster.format.tasks(rows.length), block.team].filter(Boolean).join(', ')}</span>
        </span>
        <ChevronDown size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <div className="card mb-4 px-4 pt-4 pb-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onEdit} className={QUIET}>
            <Pencil size={18} strokeWidth={2.6} aria-hidden="true" />
            {text.roster.format.editService}
          </button>
          <button type="button" onClick={() => onRow(null)} className={QUIET}>
            <Plus size={18} strokeWidth={3} aria-hidden="true" />
            {text.roster.format.addTask}
          </button>
        </div>
        {sectionsOf(rows).map((section) => (
          <section key={section.name} aria-label={section.name} className="mt-4">
            <h3 className="text-base text-muted">{section.name}</h3>
            <ul className="divide-y divide-line">
              {section.rows.map((row, i) => (
                <li key={row.id} className="flex items-center gap-1">
                  <button type="button" aria-label={text.roster.format.editTaskFor(row.name)} onClick={() => onRow(row)} className="min-h-12 min-w-0 flex-1 py-1.5 text-left">
                    <span className="block leading-tight font-bold">{row.name}</span>
                    {row.note && <span className="block text-sm leading-tight text-muted">{row.note}</span>}
                  </button>
                  <Move label={text.roster.format.up(row.name)} icon={ChevronUp} disabled={i === 0 || move.isPending} onClick={() => move.mutate({ id: row.id, up: true })} />
                  <Move
                    label={text.roster.format.down(row.name)}
                    icon={ChevronDown}
                    disabled={i === section.rows.length - 1 || move.isPending}
                    onClick={() => move.mutate({ id: row.id, up: false })}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
        <ErrorNote error={move.error} className="mt-3" />
      </div>
    </details>
  )
}

const Move = ({ label, icon: Icon, ...props }: { label: string; icon: typeof ChevronUp; disabled: boolean; onClick: () => void }) => (
  <button type="button" aria-label={label} {...props} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary hover:bg-canvas disabled:opacity-25">
    <Icon size={24} strokeWidth={3} aria-hidden="true" />
  </button>
)

/** Tombol simpan, batal, dan hapus yang sama untuk ibadah dan tugas. */
function Actions({ pending, onRemove, removeLabel, onClose }: { pending: boolean; onRemove: (() => void) | null; removeLabel: string; onClose: () => void }) {
  return (
    <div className="grid gap-3 pt-2">
      <Button type="submit" disabled={pending}>{pending ? text.saving : text.save}</Button>
      <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      {onRemove && (
        <button type="button" disabled={pending} onClick={onRemove} className="flex min-h-12 items-center justify-center gap-2 rounded-full font-bold text-danger">
          <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
          {removeLabel}
        </button>
      )}
    </div>
  )
}

function Confirm({ title, body, action, pending, error, onYes, onClose }: { title: string; body: string; action: string; pending: boolean; error: Parameters<typeof ErrorNote>[0]['error']; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mt-2 text-lg text-muted">{body}</p>
      <ErrorNote error={error} className="mt-4" />
      <div className="mt-6 grid gap-3">
        <Button tone="danger" disabled={pending} onClick={onYes}>{pending ? text.deleting : action}</Button>
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </div>
    </Sheet>
  )
}

function BlockSheet({ block, blocks, special, onClose }: { block: RosterBlock | null; blocks: RosterBlock[]; special: string | null; onClose: () => void }) {
  const [name, setName] = useState(block?.name ?? '')
  const [time, setTime] = useState(block?.time ?? '')
  const [team, setTeam] = useState(block?.team ?? '')
  const [copyFrom, setCopyFrom] = useState(blocks[0]?.id ?? '')
  const [checked, setChecked] = useState(false)
  const [removing, setRemoving] = useState(false)
  const teams = optionsWith(TEAMS, (useHelpers().data ?? []).flatMap((item) => item.teams).concat(block?.team ?? []))
  const save = useAction((api, input: Parameters<typeof api.saveBlock>[0]) => api.saveBlock(input))
  const remove = useAction((api, id: string) => api.removeBlock(id))
  const nameError = name.trim() === '' ? text.roster.format.missing : null
  const timeError = time === '' ? text.roster.format.timeMissing : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (nameError || timeError || save.isPending) return
    save.mutate(
      { id: block?.id ?? null, name, time, team: team || null, specialDate: special, copyFrom: block ? null : copyFrom || null },
      { onSuccess: onClose },
    )
  }
  if (removing)
    return (
      <Confirm
        key="hapus"
        title={text.roster.format.removeTitle(block!.name)}
        body={text.roster.format.removeBody}
        action={text.roster.format.removeService}
        pending={remove.isPending}
        error={remove.error}
        onYes={() => remove.mutate(block!.id, { onSuccess: onClose })}
        onClose={onClose}
      />
    )
  return (
    <Sheet key="isi" title={block ? text.roster.format.editServiceTitle : text.roster.format.addServiceTitle} onClose={onClose}>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <NameField label={text.roster.format.serviceName} placeholder={text.examples.weekly} kind="hal" value={name} onValue={setName} error={checked ? nameError : null} />
        <TimeField label={text.roster.format.time} value={time} onChange={setTime} error={checked ? timeError : null} />
        <Choice label={text.roster.format.team} value={team} onChange={setTeam} empty={text.helpers.noTeamChoice} options={teams.map((item) => [item, item])} />
        {!block && (
          <Choice
            label={text.roster.format.copyFrom}
            value={copyFrom}
            onChange={setCopyFrom}
            empty={text.roster.format.copyNone}
            options={blocks.map((item) => [item.id, item.name])}
          />
        )}
        <ErrorNote error={save.error} />
        <Actions pending={save.isPending} onRemove={block && (() => setRemoving(true))} removeLabel={text.roster.format.removeService} onClose={onClose} />
      </form>
    </Sheet>
  )
}

const Choice = ({ label, value, onChange, empty, options }: { label: string; value: string; onChange: (value: string) => void; empty: string; options: [string, string][] }) => (
  <Field label={label}>
    {(props) => <Select {...props} label={label} options={[{ value: '', label: empty }, ...options.map(([id, name]) => ({ value: id, label: name }))]} value={value} onChange={onChange} />}
  </Field>
)

function RowSheet({ block, row, blocks, onClose }: { block: RosterBlock; row: RosterRow | null; blocks: RosterBlock[]; onClose: () => void }) {
  const sections = [...new Set([...block.rows, ...blocks.flatMap((item) => item.rows)].map((item) => item.section))]
  const [name, setName] = useState(row?.name ?? '')
  const [note, setNote] = useState(row?.note ?? '')
  const [section, setSection] = useState(row?.section ?? '')
  const [duty, setDuty] = useState(row?.duty ?? '')
  const [checked, setChecked] = useState(false)
  const [removing, setRemoving] = useState(false)
  const duties = optionsWith(DUTIES, row?.duty ? [row.duty] : [])
  const save = useAction((api, input: Parameters<typeof api.saveRow>[0]) => api.saveRow(input))
  const remove = useAction((api, id: string) => api.removeRow(id))
  const nameError = name.trim() === '' ? text.roster.format.missing : null
  const sectionError = section.trim() === '' ? text.roster.format.sectionMissing : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (nameError || sectionError || save.isPending) return
    save.mutate({ id: row?.id ?? null, blockId: block.id, section, name, note: note || null, duty: duty || null }, { onSuccess: onClose })
  }
  if (removing)
    return (
      <Confirm
        key="hapus"
        title={text.roster.format.removeTitle(row!.name)}
        body={text.roster.format.removeBody}
        action={text.roster.format.removeTask}
        pending={remove.isPending}
        error={remove.error}
        onYes={() => remove.mutate(row!.id, { onSuccess: onClose })}
        onClose={onClose}
      />
    )
  return (
    <Sheet key="isi" title={row ? text.roster.format.editTaskTitle : text.roster.format.addTaskTitle} onClose={onClose}>
      <p className="text-muted">{block.name}</p>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <NameField label={text.roster.format.taskName} placeholder={text.examples.task} kind="hal" value={name} onValue={setName} error={checked ? nameError : null} />
        <TextField label={text.roster.format.taskNote} placeholder={text.examples.taskNote} value={note} onChange={(event) => setNote(event.target.value)} />
        <div>
          <div role="group" aria-label={text.roster.format.section}>
            <p className="mb-1.5 font-bold">{text.roster.format.section}</p>
            <div className="flex flex-wrap gap-2">
              {sections.map((item) => (
                <Chip key={item} active={section === item} onClick={() => setSection(item)}>{item}</Chip>
              ))}
            </div>
          </div>
          <NameInput
            aria-label={text.roster.format.otherSection}
            placeholder={text.roster.format.otherSection}
            kind="hal"
            value={sections.includes(section) ? '' : section}
            onValue={setSection}
            className={`${FIELD} mt-2`}
          />
          {checked && sectionError && <p className="mt-1.5 font-bold text-danger">{sectionError}</p>}
        </div>
        <div>
          <Choice label={text.roster.format.duty} value={duty} onChange={setDuty} empty={text.roster.format.noDuty} options={duties.map((item) => [item, item])} />
          <p className="mt-1.5 text-muted">{text.roster.format.dutyHint}</p>
        </div>
        <ErrorNote error={save.error} />
        <Actions pending={save.isPending} onRemove={row && (() => setRemoving(true))} removeLabel={text.roster.format.removeTask} onClose={onClose} />
      </form>
    </Sheet>
  )
}

/** month dan onAdded: dibuka dari Buat Jadwal, jadi tanggalnya di bulan itu dan setelahnya kembali ke sana. */
export function SpecialSheet({ month, onAdded, onClose }: { month?: string; onAdded?: (date: string) => void; onClose: () => void }) {
  const { today } = useData()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [checked, setChecked] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const add = useAction((api, input: { date: string; title: string }) => api.addSpecialDay(input.date, input.title))
  const titleError = title.trim() === '' ? text.roster.specialMissing : null
  const dateError = date === '' ? text.roster.specialDateMissing : null
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (titleError || dateError || add.isPending) return
    add.mutate(
      { date, title },
      {
        onSuccess: () => {
          if (onAdded) {
            // Jadwalnya sendiri belum dibuat, jadi pesannya hanya soal harinya.
            toast(text.roster.making.added(title.trim()))
            onAdded(date)
            onClose()
            return
          }
          toast(text.roster.specialAdded(title.trim()))
          navigate(`/jadwal?bulan=${date.slice(0, 7)}&tanggal=${date}`)
        },
      },
    )
  }
  return (
    <Sheet title={text.roster.addSpecialTitle} onClose={onClose}>
      <p className="mt-1 text-muted">{text.roster.addSpecialBody}</p>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <NameField label={text.roster.specialTitle} placeholder={text.examples.special} kind="hal" value={title} onValue={setTitle} error={checked ? titleError : null} />
        <DateField label={text.roster.specialDate} min={month && `${month}-01` > today ? `${month}-01` : today} max={month && addDays(`${shiftMonth(month, 1)}-01`, -1)} value={date} onChange={setDate} error={checked ? dateError : null} />
        <ErrorNote error={add.error} />
        <Actions pending={add.isPending} onRemove={null} removeLabel="" onClose={onClose} />
      </form>
    </Sheet>
  )
}

/** onRemoved: dibuka dari Buat Jadwal, jadi tidak perlu berpindah halaman. */
export function RemoveSpecial({ day, name, onRemoved, onClose }: { day: string; name: string; onRemoved?: () => void; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const remove = useAction((api, date: string) => api.removeSpecialDay(date))
  return (
    <Confirm
      title={text.roster.removeSpecialTitle(name)}
      body={text.roster.removeSpecialBody}
      action={text.roster.removeSpecial(name)}
      pending={remove.isPending}
      error={remove.error}
      onYes={() =>
        remove.mutate(day, {
          onSuccess: () => {
            toast(text.deleted)
            if (onRemoved) onRemoved()
            else navigate(`/jadwal?bulan=${day.slice(0, 7)}`, { replace: true })
          },
        })
      }
      onClose={onClose}
    />
  )
}
