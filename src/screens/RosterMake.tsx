import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../components/data'
import { SheetBar, Toggle, UnsavedSheet } from '../components/form'
import { TimeField } from '../components/picker'
import { Button, choiceLook, Dismiss, Sheet } from '../components/ui'
import type { Roster, RosterBlock, RosterDay } from '../data/api'
import { useAction, useData } from '../data/provider'
import { plannedOn, timeOn } from '../domain/roster'
import { dotted, formatLongDate } from '../domain/time'
import { monthTitle, text } from '../text/id'
import { RemoveSpecial, SpecialSheet } from './RosterFormat'

const copy = text.roster.making
const titleOf = (day: RosterDay) => day.title ?? text.roster.special
const nameOf = (day: RosterDay) => (day.special ? `${titleOf(day)}, ${formatLongDate(day.day)}` : formatLongDate(day.day))
/** Ibadah yang sudah dihapus dari format masih ikut selama ada nama lamanya, tetapi jamnya tidak perlu diatur lagi. */
const servicesOf = (roster: Roster, day: RosterDay) => plannedOn(roster, day).filter((block) => !block.removed)
/** ID ibadah ke jamnya. Null berarti ditiadakan. */
type Times = Record<string, string | null>
const savedTimes = (roster: Roster, day: RosterDay): Times => Object.fromEntries(servicesOf(roster, day).map((block) => [block.id, timeOn(roster, block, day.day)]))

/** JD-12: tanggalnya dipilih, jamnya langsung terlihat dan bisa diubah di bawahnya, lalu sebulan dibuat sekaligus. */
export function MakeSheet({ roster, month, onClose }: { roster: Roster; month: string; onClose: () => void }) {
  const { today } = useData()
  const days = roster.days.filter((day) => day.day >= today)
  const [picked, setPicked] = useState('')
  const [open, setOpen] = useState<'special' | 'remove' | 'leave' | null>(null)
  /** Yang diubah di sini baru tersimpan waktu Buat Jadwal ditekan. */
  const [edits, setEdits] = useState<Record<string, Times>>({})
  const toast = useToast()
  const day = days.find((item) => item.day === picked) ?? days[0]
  const timesOf = (item: RosterDay) => {
    const saved = savedTimes(roster, item)
    const edited = Object.entries(edits[item.day] ?? {}).filter(([id]) => id in saved)
    return { ...saved, ...Object.fromEntries(edited) }
  }
  const unsaved = days.filter((item) => {
    const saved = savedTimes(roster, item)
    return Object.entries(timesOf(item)).some(([id, time]) => time !== saved[id])
  })
  const make = useAction(async (api) => {
    for (const item of unsaved) await api.saveTimes(item.day, timesOf(item))
    return api.makeRoster(month)
  })
  const total = days.flatMap((item) => Object.values(timesOf(item))).filter((time) => time !== null).length
  const back = () => setOpen(null)

  if (open === 'leave') return <UnsavedSheet key="keluar" onLeave={onClose} onStay={back} />
  if (open === 'special') return <SpecialSheet key="khusus" month={month} onAdded={setPicked} onClose={back} />
  if (open === 'remove' && day) return <RemoveSpecial key="hapus" day={day.day} name={titleOf(day)} onRemoved={back} onClose={back} />
  const close = () => (unsaved.length > 0 ? setOpen('leave') : onClose())
  return (
    <Sheet key="buat" title={copy.title(monthTitle(month))} onClose={close}>
      <p className="mt-1 leading-snug text-muted">{copy.body}</p>
      <div role="group" aria-label={text.roster.days} className={`mt-4 grid gap-1.5 ${days.length === 5 ? 'grid-cols-3 min-[380px]:grid-cols-6' : 'grid-cols-5'}`}>
        {days.map((item) => {
          const times = timesOf(item)
          const changed = servicesOf(roster, item).some((block) => times[block.id] !== block.time)
          return <DayTile key={item.day} day={item} changed={changed} active={item === day} onClick={() => setPicked(item.day)} />
        })}
        <button type="button" aria-label={text.roster.addSpecial} onClick={() => setOpen('special')} className="flex min-h-17 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] border-2 border-dashed border-outline text-xs leading-tight font-bold hover:bg-canvas sm:text-sm">
          <Plus size={20} strokeWidth={3} aria-hidden="true" />
          {text.roster.special}
        </button>
      </div>
      {day && (
        <section aria-label={nameOf(day)} className="mt-5">
          <h3 className="text-lg leading-tight">{nameOf(day)}</h3>
          <TimeRows blocks={servicesOf(roster, day)} times={timesOf(day)} onChange={(id, time) => setEdits((now) => ({ ...now, [day.day]: { ...now[day.day], [id]: time } }))} />
          {day.special && (
            <button type="button" onClick={() => setOpen('remove')} className="-mx-3 mt-1 inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-bold text-danger hover:bg-danger-soft">
              <Trash2 size={18} strokeWidth={2.8} aria-hidden="true" />
              {text.roster.removeSpecial(titleOf(day))}
            </button>
          )}
        </section>
      )}
      <SheetBar error={make.error} note={copy.note(total)}>
        <Button
          disabled={make.isPending}
          onClick={() =>
            make.mutate(undefined, {
              onSuccess: (added) => {
                toast(copy.done(monthTitle(month), added))
                onClose()
              },
            })
          }
        >
          {make.isPending ? copy.doing : text.roster.make}
        </Button>
        <Dismiss onClick={close}>{text.cancel}</Dismiss>
      </SheetBar>
    </Sheet>
  )
}

/** Bulannya sudah ada di judul lembarnya, jadi di sini cukup hari dan angkanya. */
function DayTile({ day, changed, active, onClick }: { day: RosterDay; changed: boolean; active: boolean; onClick: () => void }) {
  const weekday = text.picker.weekdays[new Date(`${day.day}T00:00:00Z`).getUTCDay()]![0]
  const note = changed ? copy.changed : day.special ? copy.special : ''
  return (
    <button type="button" aria-label={[nameOf(day), changed && copy.changed.toLowerCase()].filter(Boolean).join(', ')} aria-pressed={active} onClick={onClick} className={`flex min-h-17 flex-col items-center justify-center rounded-[1.25rem] leading-tight ${choiceLook(active)}`}>
      <span className={`text-sm leading-tight font-bold ${active ? '' : 'text-muted'}`}>{weekday}</span>
      <span className="font-display text-2xl leading-none font-bold tabular-nums">{Number(day.day.slice(8))}</span>
      {note && <span className="mt-0.5 text-xs leading-tight font-bold">{note}</span>}
    </button>
  )
}

/** Jam di kiri bisa diganti. Yang dimatikan tidak ada di tanggal itu. */
function TimeRows({ blocks, times, onChange }: { blocks: RosterBlock[]; times: Times; onChange: (id: string, time: string | null) => void }) {
  return (
    <ul className="mt-1 divide-y divide-line">
      {blocks.map((block) => {
        const time = times[block.id] ?? null
        return (
          <li key={block.id} className="flex items-center gap-3 py-1">
            <span className="w-26 shrink-0 max-[379px]:w-19">
              {time === null ? <span className="flex min-h-11 items-center px-3 text-muted">{text.roster.times.off}</span> : <TimeField bare label={text.roster.times.of(block.name)} value={time} onChange={(next) => onChange(block.id, next)} />}
            </span>
            <span className="min-w-0 flex-1">
              <Toggle label={block.name} body={time === block.time ? undefined : text.roster.times.usual(dotted(block.time))} checked={time !== null} onChange={(on) => onChange(block.id, on ? block.time : null)} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** JD-13: jam semua ibadah di satu tanggal. Yang dimatikan ditiadakan di tanggal itu saja. */
export function TimesSheet({ roster, day, onClose }: { roster: Roster; day: RosterDay; onClose: () => void }) {
  const [times, setTimes] = useState(() => savedTimes(roster, day))
  const toast = useToast()
  const save = useAction((api) => api.saveTimes(day.day, times))
  return (
    <Sheet title={nameOf(day)} onClose={onClose}>
      <TimeRows blocks={servicesOf(roster, day)} times={times} onChange={(id, time) => setTimes((now) => ({ ...now, [id]: time }))} />
      <SheetBar error={save.error}>
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate(undefined, {
              onSuccess: () => {
                toast(text.saved)
                onClose()
              },
            })
          }
        >
          {save.isPending ? text.saving : text.save}
        </Button>
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </SheetBar>
    </Sheet>
  )
}
