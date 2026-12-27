import { ChevronLeft, ChevronRight, CopyPlus, Pencil, Settings2, Share2 } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, FIELD, Field, NameField, SearchField, TextField } from '../components/form'
import { FilterBar, ListCount, NoMatch, useList } from '../components/filter'
import { Page } from '../components/Page'
import { Select } from '../components/picker'
import { Button, Chip, ChipRow, keyStyle, Sheet } from '../components/ui'
import type { Roster, RosterBlock, RosterDay, RosterRow } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useRoster, useSetCell } from '../data/roster'
import { addDays, shiftMonth } from '../domain/calendar'
import { rosterFields } from '../domain/lists'
import { blocksOn, cellMatches, cellsOf, comingSunday, createBoard, sectionsOf, type RosterCell, type Assigned, type Board, type Candidate, type Problem } from '../domain/roster'
import { dotted, formatLongDate, formatMediumDate, formatShortDate } from '../domain/time'
import { shareFiles, shareText } from '../lib/share'
import { useWide } from '../lib/wide'
import { rosterPicture, rosterTable, rosterText } from '../report/roster'
import { monthTitle, text } from '../text/id'
import { PublishBar } from './RosterPublish'

const isMonth = (value: string | null): value is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '')
type Go = (changes: Record<string, string>) => void
type Open = { type: 'cell'; block: RosterBlock; row: RosterRow; day: RosterDay } | { type: 'day' | 'copy' | 'share' }

const problemText = (problem: Problem) =>
  problem.type === 'clash' ? text.roster.problems.clash(problem.service, dotted(problem.time)) : text.roster.problems[problem.type]

export function RosterScreen() {
  const { today } = useData()
  const [params, setParams] = useSearchParams()
  const asked = params.get('bulan')
  const month = isMonth(asked) ? asked : comingSunday(today).slice(0, 7)
  const query = useRoster(month)
  const editor = useSession().role === 'superadmin'
  const [sharing, setSharing] = useState(false)
  const go: Go = (changes) =>
    setParams((now) => new URLSearchParams({ ...Object.fromEntries(now), ...changes }), { replace: true })
  const move = (by: number) => go({ bulan: shiftMonth(month, by), tanggal: '' })
  const wide = useWide()
  const months = (
    <div className={`flex items-center justify-between rounded-full border-2 border-line bg-surface ${wide ? 'w-72' : 'mt-2 sm:max-w-sm'}`}>
      <Arrow label={text.roster.previous} icon={ChevronLeft} onClick={() => move(-1)} />
      <h2 className="text-lg" aria-live="polite">{monthTitle(month)}</h2>
      <Arrow label={text.roster.next} icon={ChevronRight} onClick={() => move(1)} />
    </div>
  )
  return (
    <Page
      title={text.roster.title}
      width="6xl"
      actions={
        <>
          {wide && months}
          <button
            type="button"
            aria-label={text.roster.share}
            disabled={!query.data || (query.data.publishedAt === null && !editor)}
            onClick={() => setSharing(true)}
            className="key size-12 shrink-0 p-0 sm:w-auto sm:px-5"
            style={keyStyle('primary')}
          >
            <Share2 size={22} strokeWidth={3} aria-hidden="true" />
            <span className="hidden sm:inline">{text.roster.share}</span>
          </button>
        </>
      }
    >
      {!wide && months}
      <Loaded query={query}>
        {(roster) => roster.publishedAt === null && !editor ? (
          <div className="flex flex-col items-center py-12 text-center">
            <KidTrio className="w-56" />
            <h3 className="mt-4 text-2xl leading-tight">{text.roster.publish.draftFor(monthTitle(month))}</h3>
            <p className="mt-1 max-w-sm text-lg text-muted">{text.roster.publish.draftForBody}</p>
          </div>
        ) : (
          <Month
            roster={roster}
            month={month}
            dayAsked={params.get('tanggal')}
            blockAsked={params.get('ibadah')}
            go={go}
            sharing={sharing}
            onShared={() => setSharing(false)}
          />
        )}
      </Loaded>
    </Page>
  )
}

const Arrow = ({ label, icon: Icon, onClick }: { label: string; icon: typeof ChevronLeft; onClick: () => void }) => (
  <button type="button" aria-label={label} onClick={onClick} className="inline-flex size-12 items-center justify-center rounded-full text-primary hover:bg-canvas">
    <Icon size={26} strokeWidth={3} aria-hidden="true" />
  </button>
)

function Month({
  roster,
  month,
  dayAsked,
  blockAsked,
  go,
  sharing,
  onShared,
}: {
  roster: Roster
  month: string
  dayAsked: string | null
  blockAsked: string | null
  go: Go
  sharing: boolean
  onShared: () => void
}) {
  const { today } = useData()
  const { role } = useSession()
  const wide = useWide()
  const board = useMemo(() => createBoard(roster), [roster])
  const [open, setOpen] = useState<Open | null>(null)
  const editable = role === 'superadmin'
  // Yang paling sering dicari adalah Minggu ini atau berikutnya.
  const day = roster.days.find((item) => item.day === dayAsked) ?? roster.days.find((item) => item.day >= today) ?? roster.days.at(-1)!
  const blocks = blocksOn(roster, day)
  const block = blocks.find((item) => item.id === blockAsked) ?? blocks[0]
  const close = () => setOpen(null)
  const format = day.special ? `/jadwal/format?tanggal=${day.day}` : '/jadwal/format'
  const pick = (at: RosterBlock, row: RosterRow, on: RosterDay) => setOpen({ type: 'cell', block: at, row, day: on })
  const cells = useMemo(() => cellsOf(roster, board), [roster, board])
  const fields = useMemo(() => rosterFields(cells), [cells])
  const tools = useList(cells, { fields, match: cellMatches })
  const finding = tools.active > 0 || tools.query.trim() !== ''
  return (
    <>
      {editable && <PublishBar roster={roster} month={month} cells={cells} onSee={(keadaan) => go({ keadaan })} />}
      <FilterBar tools={tools} search={text.roster.searchLabel} done={tools.shown.length === 0 ? null : text.filter.show(text.roster.found(tools.shown.length))} />
      {finding && (
        <>
          <ListCount tools={tools} count={text.roster.found} />
          {tools.shown.length === 0 ? (
            <NoMatch tools={tools}>{text.roster.noMatch}</NoMatch>
          ) : (
            <Found cells={tools.shown} onPick={editable ? pick : null} />
          )}
        </>
      )}
      {!finding && (
        <>
          <div className="mt-3 space-y-2">
            <ChipRow key={month} label={text.roster.days}>
              {roster.days.map((item) => (
                <Chip key={item.day} active={item.day === day.day} onClick={() => go({ tanggal: item.day })}>
                  {item.title && item.special ? text.roster.dayTitled(formatShortDate(item.day), item.title) : formatShortDate(item.day)}
                </Chip>
              ))}
            </ChipRow>
            <DayInfo day={day} board={board} open={blocks.reduce((sum, item) => sum + board.open(item, day.day), 0)} onEdit={editable ? () => setOpen({ type: 'day' }) : null} />
            <ChipRow key={day.special ? day.day : 'mingguan'} label={text.roster.services}>
              {blocks.map((item) => {
                const empty = board.open(item, day.day)
                return (
                  <Chip key={item.id} active={item.id === block?.id} onClick={() => go({ ibadah: item.id })}>
                    <span className="mt-1 block leading-tight">{item.name}</span>{' '}
                    <span className="mb-1 block text-sm leading-tight font-semibold">
                      {empty > 0 ? text.roster.chipOpen(dotted(item.time), empty) : dotted(item.time)}
                    </span>
                  </Chip>
                )
              })}
            </ChipRow>
          </div>

          {block ? (
            <section aria-label={block.name} className="mt-3">
              <h2 className="text-2xl leading-tight">{text.roster.serviceAt(block.name, dotted(block.time))}</h2>
              <p className="font-bold text-muted">{[block.team, text.roster.open(board.open(block, day.day))].filter(Boolean).join(', ')}</p>
              {wide ? (
                <Grid roster={roster} board={board} block={block} day={day} onDay={(tanggal) => go({ tanggal })} onPick={editable ? (row, on) => pick(block, row, on) : null} />
              ) : (
                <Tasks board={board} block={block} day={day} onPick={editable ? (row) => pick(block, row, day) : null} />
              )}
            </section>
          ) : (
            <p className="py-10 text-center font-bold text-muted">{text.roster.empty}</p>
          )}
          {editable && (
            <div className="mt-4 flex flex-wrap gap-3">
              {block && !day.special && (
                <Button tone="plain" className="flex-1 text-base sm:flex-none" onClick={() => setOpen({ type: 'copy' })}>
                  <CopyPlus size={20} strokeWidth={2.8} aria-hidden="true" />
                  {text.roster.copy}
                </Button>
              )}
              <Link to={format} className="key flex-1 text-base ring-2 ring-line ring-inset sm:flex-none" style={keyStyle('plain')}>
                <Settings2 size={20} strokeWidth={2.8} aria-hidden="true" />
                {day.special ? text.roster.specialFormat(day.title ?? text.roster.special) : text.roster.format.open}
              </Link>
            </div>
          )}
        </>
      )}

      {open?.type === 'cell' && <CellSheet board={board} month={month} block={open.block} row={open.row} day={open.day.day} onClose={close} />}
      {open?.type === 'day' && <DaySheet roster={roster} day={day} onClose={close} />}
      {open?.type === 'copy' && block && <CopySheet roster={roster} block={block} day={day.day} onClose={close} />}
      {sharing && block && <ShareSheet roster={roster} board={board} month={month} blocks={blocks} block={block} day={day} onClose={onShared} />}
    </>
  )
}

function DayInfo({ day, board, open, onEdit }: { day: RosterDay; board: Board; open: number; onEdit: (() => void) | null }) {
  const details: [string, string][] = [
    [text.roster.dressCode, day.dressCode ?? ''],
    [text.roster.note, day.note ?? ''],
    [text.roster.leaves, day.leaves.map(board.nameOf).join(', ')],
  ]
  const filled = details.filter(([, value]) => value)
  return (
    <section aria-label={formatLongDate(day.day)} className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl leading-tight">{day.special && day.title ? `${day.title}, ${formatLongDate(day.day)}` : formatLongDate(day.day)}</h2>
          <p className={`font-bold ${open > 0 ? 'text-warn' : 'text-success'}`}>{text.roster.openAll(open)}</p>
        </div>
        {onEdit && (
          <button type="button" onClick={onEdit} className="-my-1 flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 font-bold text-primary hover:bg-primary-soft">
            <Pencil size={18} strokeWidth={2.8} aria-hidden="true" />
            {text.roster.editDay}
          </button>
        )}
      </div>
      {filled.length > 0 ? (
        <dl className="mt-2 space-y-1">
          {filled.map(([label, value]) => (
            <div key={label} className="flex gap-3">
              <dt className="w-24 shrink-0 font-semibold text-muted">{label}</dt>
              <dd className="min-w-0 font-extrabold whitespace-pre-line">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-1 text-muted">{text.roster.noInfo}</p>
      )}
    </section>
  )
}

const Names = ({ items }: { items: Assigned[] }) =>
  items.length === 0 ? (
    <span className="font-bold text-warn">{text.roster.notFilled}</span>
  ) : (
    items.map((item, i) => (
      <span key={i} className="block">
        <span className="font-extrabold">{item.name}</span>
        {item.problems.length > 0 && (
          <span className="block text-sm leading-tight font-bold text-danger first-letter:uppercase">{item.problems.map(problemText).join(', ')}</span>
        )}
      </span>
    ))
  )

const TaskName = ({ row }: { row: RosterRow }) => (
  <>
    <span className="block leading-tight font-bold">{row.name}</span>
    {(row.removed || row.note) && (
      <span className="block text-sm leading-tight text-muted">{row.removed ? text.roster.retired : row.note}</span>
    )}
  </>
)

function TaskLine({ row, items, onPick }: { row: RosterRow; items: Assigned[]; onPick: (() => void) | null }) {
  const look = 'flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left'
  const content = (
    <>
      <span className="w-[42%] shrink-0"><TaskName row={row} /></span>
      <span className="min-w-0 flex-1 leading-snug"><Names items={items} /></span>
    </>
  )
  return (
    <li>
      {onPick && !row.removed ? (
        <button type="button" onClick={onPick} className={`${look} active:bg-canvas`}>
          {content}
          <ChevronRight size={20} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />
        </button>
      ) : (
        <div className={look}>{content}</div>
      )}
    </li>
  )
}

/** HP: satu tanggal, satu ibadah. */
function Tasks({ board, block, day, onPick }: { board: Board; block: RosterBlock; day: RosterDay; onPick: ((row: RosterRow) => void) | null }) {
  const rows = block.rows.filter((row) => !row.removed || board.assigned(block, row, day.day).length > 0)
  return sectionsOf(rows).map((section) => (
    <section key={section.name} aria-label={section.name} className="mt-4">
      <h3 className="mb-1.5 text-lg text-muted">{section.name}</h3>
      <ul className="card divide-y-2 divide-line overflow-hidden">
        {section.rows.map((row) => <TaskLine key={row.id} row={row} items={board.assigned(block, row, day.day)} onPick={onPick && (() => onPick(row))} />)}
      </ul>
    </section>
  ))
}

/** Hasil pencarian dan filter: tugas sebulan, dikelompokkan per tanggal lalu per ibadah. */
function Found({ cells, onPick }: { cells: RosterCell[]; onPick: ((block: RosterBlock, row: RosterRow, day: RosterDay) => void) | null }) {
  const days = [...new Map(cells.map((cell) => [cell.day.day, cell.day])).values()]
  return days.map((day) => {
    const here = cells.filter((cell) => cell.day.day === day.day)
    const blocks = [...new Map(here.map((cell) => [cell.block.id, cell.block])).values()]
    return (
      <section key={day.day} aria-label={formatLongDate(day.day)} className="mt-4 first-of-type:mt-0">
        <h2 className="text-xl leading-tight">{day.special && day.title ? `${day.title}, ${formatLongDate(day.day)}` : formatLongDate(day.day)}</h2>
        <div className="mt-2 grid items-start gap-3 xl:grid-cols-2">
          {blocks.map((block) => (
            <section key={block.id} aria-label={block.name} className="card overflow-hidden">
              <h3 className="border-b-2 border-line bg-canvas px-4 py-2 text-lg leading-tight">{text.roster.serviceAt(block.name, dotted(block.time))}</h3>
              <ul className="divide-y-2 divide-line">
                {here.filter((cell) => cell.block.id === block.id).map(({ row, items }) => (
                  <TaskLine key={row.id} row={row} items={items} onPick={onPick && (() => onPick(block, row, day))} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    )
  })
}

/** Laptop: satu ibadah selama sebulan, seperti lembar jadwal. */
function Grid({
  roster,
  board,
  block,
  day,
  onDay,
  onPick,
}: {
  roster: Roster
  board: Board
  block: RosterBlock
  day: RosterDay
  onDay: (day: string) => void
  onPick: ((row: RosterRow, day: RosterDay) => void) | null
}) {
  const days = roster.days.filter((item) => (block.specialDate ? item.day === block.specialDate : !item.special))
  return (
    <div className="card mt-3 overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `${14 + 8.5 * days.length}rem` }}>
        <thead>
          <tr className="border-b-2 border-line">
            <th scope="col" className="w-56 px-4 py-2 font-bold text-muted">{text.roster.task}</th>
            {days.map((item) => (
              <th key={item.day} scope="col" className={`p-1 align-top ${item.day === day.day ? 'bg-primary-soft' : ''}`}>
                <button type="button" aria-pressed={item.day === day.day} onClick={() => onDay(item.day)} className="min-h-11 w-full rounded-xl px-2 py-1 text-left">
                  <span className="block font-display text-lg leading-tight font-bold">{formatShortDate(item.day)}</span>
                  {item.dressCode && <span className="block text-sm leading-tight font-semibold text-muted">{item.dressCode}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        {sectionsOf(block.rows).map((section) => (
          <tbody key={section.name}>
            <tr className="bg-canvas">
              <th scope="rowgroup" colSpan={days.length + 1} className="px-4 py-1 font-display text-lg font-bold text-primary">{section.name}</th>
            </tr>
            {section.rows.map((row) => (
              <tr key={row.id} className="border-t-2 border-line">
                <th scope="row" className="px-4 py-2 font-normal"><TaskName row={row} /></th>
                {days.map((item) => {
                  const items = board.assigned(block, row, item.day)
                  const names = row.removed && items.length === 0 ? null : <Names items={items} />
                  return (
                    <td key={item.day} className={`h-px p-0 leading-snug ${item.day === day.day ? 'bg-primary-soft/50' : ''}`}>
                      {onPick && !row.removed ? (
                        <button
                          type="button"
                          onClick={() => onPick(row, item)}
                          className={`h-full min-h-11 w-full px-3 py-1.5 text-left hover:bg-primary-soft ${items.length === 0 ? 'bg-warn-soft/60' : ''}`}
                        >
                          <span className="sr-only">{text.roster.cell(row.name, formatShortDate(item.day))} </span>
                          {names}
                        </button>
                      ) : (
                        <div className="px-3 py-1.5">{names}</div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function CellSheet({ board, month, block, row, day, onClose }: { board: Board; month: string; block: RosterBlock; row: RosterRow; day: string; onClose: () => void }) {
  // Urutannya ditahan selama lembar ini terbuka, supaya nama tidak berpindah saat data diambil ulang.
  const [candidates] = useState(() => board.candidates(block, row, day))
  const [current] = useState(() => board.assigned(block, row, day))
  const [picked, setPicked] = useState(() => current.flatMap((item) => item.helperId ?? []))
  const [others, setOthers] = useState(() => current.filter((item) => !item.helperId).map((item) => item.name).join(', '))
  const [query, setQuery] = useState('')
  const save = useSetCell(month)
  const form = useId()
  const found = candidates.filter((item) => item.person.name.toLowerCase().includes(query.trim().toLowerCase()))
  const groups = [
    { label: text.roster.picker.fits(row.duty ?? ''), items: found.filter((item) => item.fits) },
    { label: text.roster.picker.rest, items: found.filter((item) => !item.fits) },
  ].filter((group) => group.items.length > 0)
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]))
  return (
    <Sheet title={row.name} onClose={onClose}>
      <p className="text-muted">{text.roster.picker.about(block.name, formatLongDate(day))}</p>
      <div className="mt-4">
        {candidates.length > 0 ? <SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} /> : <p className="font-bold text-warn">{text.roster.picker.nobody}</p>}
      </div>
      {candidates.length > 0 && found.length === 0 && <p className="py-6 text-center font-bold text-muted">{text.roster.picker.none}</p>}
      {groups.map((group) => (
        <fieldset key={group.label} className="mt-4">
          <legend className="font-bold text-muted">{group.label}</legend>
          {group.items.map((item) => (
            <Option key={item.person.id} item={item} block={block} checked={picked.includes(item.person.id)} onChange={() => toggle(item.person.id)} />
          ))}
        </fieldset>
      ))}
      <div className="mt-4">
        <NameField
          form={form}
          label={text.roster.picker.other}
          value={others}
          onValue={setOthers}
          hint={<p className="text-muted">{text.roster.picker.otherHint}</p>}
        />
      </div>
      <form
        id={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (save.isPending) return
          save.mutate(
            { rowId: row.id, day, helperIds: picked, otherNames: others.split(',').map((name) => name.trim()).filter(Boolean) },
            { onSuccess: onClose },
          )
        }}
      />
      <SheetBar error={save.error}>
        <Button type="submit" form={form} disabled={save.isPending}>
          {save.isPending ? text.saving : text.save}
        </Button>
        <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
      </SheetBar>
    </Sheet>
  )
}

/** Tombol yang tetap terlihat walaupun isi lembarnya panjang. */
const SheetBar = ({ error, children }: { error: Parameters<typeof ErrorNote>[0]['error']; children: React.ReactNode }) => (
  <div className="sticky -bottom-px -mx-6 mt-4 bg-surface px-6 pt-3">
    <ErrorNote error={error} className="mb-3" />
    <div className="grid grid-flow-col auto-cols-fr gap-3 pb-2">{children}</div>
  </div>
)

function Option({ item, block, checked, onChange }: { item: Candidate; block: RosterBlock; checked: boolean; onChange: () => void }) {
  const { person, times, here, problems } = item
  return (
    <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ${checked ? 'bg-primary-soft' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="size-6 shrink-0 accent-primary" />
      <span className="min-w-0">
        <span className="block leading-tight font-extrabold">{person.name}</span>
        <span className="block text-sm leading-tight text-muted">
          {[block.team && person.teams.includes(block.team) ? block.team : null, text.roster.picker.times(times)].filter(Boolean).join(', ')}
        </span>
        {here.length > 0 && <span className="block text-sm leading-tight font-semibold text-muted">{text.roster.picker.here(here.join(', '))}</span>}
        {problems.length > 0 && (
          <span className="block text-sm leading-tight font-bold text-danger first-letter:uppercase">{problems.map(problemText).join(', ')}</span>
        )}
      </span>
    </label>
  )
}

function DaySheet({ roster, day, onClose }: { roster: Roster; day: RosterDay; onClose: () => void }) {
  const [title, setTitle] = useState(day.title ?? '')
  const [dressCode, setDressCode] = useState(day.dressCode ?? '')
  const [note, setNote] = useState(day.note ?? '')
  const [leaves, setLeaves] = useState(day.leaves)
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState(false)
  const toast = useToast()
  const save = useAction((api, input: Omit<RosterDay, 'special'>) => api.saveDay(input))
  const titleError = day.special && title.trim() === '' ? text.roster.specialMissing : null
  const people = roster.people.filter(
    (person) => (person.active || day.leaves.includes(person.id)) && person.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  // Yang sudah tercatat izin di atas, supaya mudah dibatalkan.
  const ordered = [...people].sort((a, b) => Number(day.leaves.includes(b.id)) - Number(day.leaves.includes(a.id)))
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (titleError || save.isPending) return
    save.mutate(
      { day: day.day, title: day.special ? title : null, dressCode, note, leaves },
      {
        onSuccess: () => {
          toast(text.saved)
          onClose()
        },
      },
    )
  }
  return (
    <Sheet title={formatLongDate(day.day)} onClose={onClose}>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        {day.special && <NameField label={text.roster.specialTitle} kind="hal" value={title} onValue={setTitle} error={checked ? titleError : null} />}
        <TextField label={text.roster.dressCode} value={dressCode} onChange={(event) => setDressCode(event.target.value)} />
        <Field label={text.roster.note}>
          {(props) => <textarea {...props} rows={3} value={note} onChange={(event) => setNote(event.target.value)} className={`${FIELD} py-3`} />}
        </Field>
        <fieldset>
          <legend className="mb-1.5 font-bold">{text.roster.leaveTitle}</legend>
          <SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} />
          <div className="mt-2 max-h-64 overflow-y-auto">
            {ordered.map((person) => (
              <label key={person.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 font-bold">
                <input
                  type="checkbox"
                  checked={leaves.includes(person.id)}
                  onChange={(event) => setLeaves((now) => (event.target.checked ? [...now, person.id] : now.filter((id) => id !== person.id)))}
                  className="size-6 shrink-0 accent-primary"
                />
                {person.name}
              </label>
            ))}
          </div>
        </fieldset>
        <SheetBar error={save.error}>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? text.saving : text.save}</Button>
          <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
        </SheetBar>
      </form>
    </Sheet>
  )
}

function CopySheet({ roster, block, day, onClose }: { roster: Roster; block: RosterBlock; day: string; onClose: () => void }) {
  const special = new Set(roster.days.filter((item) => item.special).map((item) => item.day))
  const choices = [1, 2, 3, 4, 5, 6, 7, 8].map((weeks) => addDays(day, -7 * weeks)).filter((item) => !special.has(item))
  const [from, setFrom] = useState(choices[0]!)
  const [all, setAll] = useState(false)
  const toast = useToast()
  const copy = useAction((api, input: { from: string; blockId: string | null }) => api.copyDay(input.from, day, input.blockId))
  return (
    <Sheet title={text.roster.copyTitle(formatMediumDate(day))} onClose={onClose}>
      <p className="mt-1 text-muted">{text.roster.copyBody}</p>
      <div className="mt-4 space-y-4">
        <Field label={text.roster.copyFrom}>
          {(props) => <Select {...props} label={text.roster.copyFrom} options={choices.map((item) => ({ value: item, label: formatLongDate(item) }))} value={from} onChange={setFrom} />}
        </Field>
        <div role="group" aria-label={text.roster.copyScope} className="grid gap-2">
          <Chip active={!all} onClick={() => setAll(false)}>{text.roster.copyThis(block.name)}</Chip>
          <Chip active={all} onClick={() => setAll(true)}>{text.roster.copyAll}</Chip>
        </div>
      </div>
      <SheetBar error={copy.error}>
        <Button
          disabled={copy.isPending}
          onClick={() =>
            copy.mutate(
              { from, blockId: all ? null : block.id },
              {
                onSuccess: (filled) => {
                  toast(text.roster.copied(filled))
                  onClose()
                },
              },
            )
          }
        >
          {copy.isPending ? text.saving : text.roster.copyDo}
        </Button>
        <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
      </SheetBar>
    </Sheet>
  )
}

function ShareSheet({
  roster,
  board,
  month,
  blocks,
  block,
  day,
  onClose,
}: {
  roster: Roster
  board: Board
  month: string
  blocks: RosterBlock[]
  block: RosterBlock
  day: RosterDay
  onClose: () => void
}) {
  const toast = useToast()
  // Gambarnya disiapkan dulu, karena menu bagikan di HP hanya terbuka kalau dipanggil tepat setelah tombol ditekan.
  const [pictures, setPictures] = useState<Record<string, File>>({})
  const [failed, setFailed] = useState(false)
  const tables = useMemo(() => new Map(blocks.map((item) => [item.id, rosterTable(roster, board, item, month)])), [blocks.map((item) => item.id).join(), roster, board, month])
  useEffect(() => {
    let closed = false
    async function prepare() {
      for (const item of [block, ...blocks.filter((other) => other.id !== block.id)]) {
        const table = tables.get(item.id)!
        const picture = await rosterPicture(table)
        if (closed) return
        setPictures((now) => ({ ...now, [item.id]: new File([picture], text.roster.file.name(item.name, table.month), { type: 'image/png' }) }))
      }
    }
    prepare().catch(() => !closed && setFailed(true))
    return () => {
      closed = true
    }
  }, [tables])
  const files = blocks.flatMap((item) => pictures[item.id] ?? [])
  const period = tables.get(block.id)!.month
  const send = async (chosen: File[]) => {
    await shareFiles(chosen)
    onClose()
  }
  const sendText = async () => {
    const outcome = await shareText(rosterText(roster, board, day))
    if (outcome === 'copied') toast(text.roster.wordsCopied)
    if (outcome === 'failed') toast(text.roster.wordsFailed)
    onClose()
  }
  const one = pictures[block.id]
  return (
    <Sheet title={text.roster.shareTitle} onClose={onClose}>
      <h3 className="mt-4 text-lg">{text.roster.picture}</h3>
      {failed && <p role="alert" className="mt-1 font-bold text-danger">{text.roster.pictureFailed}</p>}
      <div className="mt-2 grid gap-3">
        <Button disabled={!one} onClick={() => void send([one!])}>
          {one || failed ? text.roster.pictureOne(block.name, period) : text.roster.preparing}
        </Button>
        {blocks.length > 1 && (
          <Button tone="plain" disabled={files.length < blocks.length} onClick={() => void send(files)}>
            {files.length === blocks.length || failed ? text.roster.pictureAll(blocks.length, period) : text.roster.preparing}
          </Button>
        )}
      </div>
      <h3 className="mt-5 text-lg">{text.roster.words}</h3>
      <Button tone="plain" className="mt-2 w-full" onClick={() => void sendText()}>{text.roster.wordsAbout(formatMediumDate(day.day))}</Button>
      <Button tone="plain" className="mt-6 w-full" onClick={onClose}>{text.cancel}</Button>
    </Sheet>
  )
}
