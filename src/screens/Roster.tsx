import { CalendarOff, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, CopyPlus, Pencil, Plus, Settings2, Share2, X } from 'lucide-react'
import { useId, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { DayLine } from '../components/DayFact'
import { Field, NameField, SearchField, SheetBar, TextField } from '../components/form'
import { FilterBar, ListCount, NoMatch, useList } from '../components/filter'
import { CalledName, Highlight, Searched } from '../components/Highlight'
import { Page } from '../components/Page'
import { Select } from '../components/picker'
import { ServicePanel, ServiceTitle } from '../components/ServicePanel'
import { ServiceTile } from '../components/ServiceTile'
import { Shirt } from '../components/Shirt'
import { Avatar, Button, Chip, ChipRow, choiceLook, Dismiss, keyStyle, QUIET, ROUND, Sheet, Tabs } from '../components/ui'
import type { Roster, RosterBlock, RosterDay, RosterRow } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useRoster, useSetCell } from '../data/roster'
import { addDays, shiftMonth } from '../domain/calendar'
import { calledAs, matchesHelper } from '../domain/helper'
import { rosterFields } from '../domain/lists'
import { blocksOn, cellMatches, cellsOf, comingSunday, createBoard, plannedOn, sectionsOf, type RosterCell, type Assigned, type Board, type Candidate, type Problem } from '../domain/roster'
import { dotted, formatLongDate, formatMediumDate, formatShortDate } from '../domain/time'
import { useWide } from '../lib/wide'
import { monthTitle, text } from '../text/id'
import { MakeSheet, TimesSheet } from './RosterMake'
import { PublishBar, PublishedSince, usePublishing } from './RosterPublish'
import { ShareSheet } from './RosterShare'

const isMonth = (value: string | null): value is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '')
type Go = (changes: Record<string, string>) => void
type Open = { type: 'cell'; block: RosterBlock; row: RosterRow; day: RosterDay } | { type: 'day' | 'copy' | 'times' }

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
  const [making, setMaking] = useState(false)
  const unmade = editor && query.data?.made === false
  // Hanya satu tombol utama di layar: membuat atau menerbitkan dulu, baru membagikan.
  const publishing = usePublishing(month, query.data, editor && !unmade) || unmade
  const go: Go = (changes) =>
    setParams((now) => new URLSearchParams({ ...Object.fromEntries(now), ...changes }), { replace: true })
  const move = (by: number) => go({ bulan: shiftMonth(month, by), tanggal: '' })
  const wide = useWide()
  const months = (
    <div className={`flex items-center justify-between ${wide ? 'mr-2 w-64' : 'sm:max-w-sm'}`}>
      <Arrow label={text.roster.previous} icon={ChevronLeft} onClick={() => move(-1)} />
      <h2 className="text-lg" aria-live="polite">{monthTitle(month)}</h2>
      <Arrow label={text.roster.next} icon={ChevronRight} onClick={() => move(1)} />
    </div>
  )
  return (
    <Page
      title={text.roster.title}
      actions={
        <>
          {wide && months}
          <button
            type="button"
            aria-label={text.roster.share}
            disabled={!query.data || unmade || (query.data.publishedAt === null && !editor)}
            onClick={() => setSharing(true)}
            className="key size-12 shrink-0 p-0 sm:w-auto sm:px-5"
            style={keyStyle(publishing ? 'plain' : 'primary')}
          >
            <Share2 size={22} strokeWidth={3} aria-hidden="true" />
            <span className="hidden sm:inline">{text.roster.share}</span>
          </button>
        </>
      }
      under={!wide && months}
    >
      <Loaded query={query}>
        {(roster) => roster.publishedAt === null && !editor ? (
          <div className="flex flex-col items-center py-12 text-center">
            <KidTrio className="w-56" />
            <h3 className="mt-4 text-2xl leading-tight">{text.roster.publish.draftFor(monthTitle(month))}</h3>
            <p className="mt-1 max-w-sm text-lg text-muted">{text.roster.publish.draftForBody}</p>
          </div>
        ) : unmade ? (
          <div className="flex flex-col items-center py-12 text-center">
            <KidTrio className="w-56" />
            <h3 className="mt-4 text-2xl leading-tight">{text.roster.unmade(monthTitle(month))}</h3>
            {month >= today.slice(0, 7) && (
              <Button className="mt-6" onClick={() => setMaking(true)}>
                <Plus size={22} strokeWidth={3} aria-hidden="true" />
                {text.roster.make}
              </Button>
            )}
          </div>
        ) : (
          <Month
            roster={roster}
            month={month}
            dayAsked={params.get('tanggal')}
            monthly={params.get('tampilan') === 'bulan'}
            blockAsked={params.get('ibadah')}
            go={go}
            sharing={sharing}
            onShared={() => setSharing(false)}
          />
        )}
      </Loaded>
      {making && unmade && <MakeSheet key={month} roster={query.data!} month={month} onClose={() => setMaking(false)} />}
    </Page>
  )
}

const Arrow = ({ label, icon: Icon, onClick }: { label: string; icon: typeof ChevronLeft; onClick: () => void }) => (
  <button type="button" aria-label={label} onClick={onClick} className={ROUND}>
    <Icon size={24} strokeWidth={3} aria-hidden="true" />
  </button>
)

function Month({
  roster,
  month,
  dayAsked,
  monthly,
  blockAsked,
  go,
  sharing,
  onShared,
}: {
  roster: Roster
  month: string
  dayAsked: string | null
  monthly: boolean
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
  // Satu bulan sekaligus hanya untuk laptop dan hanya untuk dibaca. Hari khusus punya ibadah sendiri, jadi tidak ikut.
  const sundays = roster.days.filter((item) => !item.special)
  const whole = wide && monthly && sundays.length > 0
  const blocks = whole ? plannedOn(roster, sundays[0]!) : blocksOn(roster, day)
  const missing = whole ? [] : plannedOn(roster, day).filter((item) => !item.removed && board.timeOn(item, day.day) === null)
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
            <Searched query={tools.search}><Found cells={tools.shown} onPick={editable ? pick : null} /></Searched>
          )}
        </>
      )}
      {!finding && (
        <>
          <div className="mt-5 flex items-center gap-5">
            {wide && sundays.length > 0 && (
              <div className="w-72 shrink-0">
                <Tabs
                  label={text.roster.view}
                  items={[
                    { title: text.roster.viewDay, active: !whole, onClick: () => go({ tampilan: '' }) },
                    { title: text.roster.viewMonth, active: whole, onClick: () => go({ tampilan: 'bulan' }) },
                  ]}
                />
              </div>
            )}
            {!whole && (
              <div className="min-w-0 flex-1">
                <ChipRow key={month} label={text.roster.days}>
                  {roster.days.map((item) => <DateTile key={item.day} day={item} today={item.day === today} active={item.day === day.day} onClick={() => go({ tanggal: item.day })} />)}
                </ChipRow>
              </div>
            )}
          </div>
          {!whole && <DayInfo day={day} blocks={blocks} board={board} onEdit={editable ? () => setOpen({ type: 'day' }) : null} />}
          <div className="mt-4">
            {/* Semua ibadah langsung terlihat tanpa digulir. Jumlah kolomnya menyisakan jarak di kiri kanan "Reguler III". */}
            <div role="group" aria-label={text.roster.services} className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3 sm:grid-cols-4 xl:grid-cols-8">
              {blocks.map((item) => <ServiceTile key={item.id} colored name={item.name} time={dotted(item.time)} active={item.id === block?.id} onClick={() => go({ ibadah: item.id })} />)}
            </div>
            {/* Di dekat jamnya, bukan di bawah daftar tugas yang panjang. */}
            {!whole && ((editable && day.day >= today) || (blocks.length > 0 && missing.length > 0)) && (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2.5">
                {editable && day.day >= today && (
                  <button type="button" className={QUIET} onClick={() => setOpen({ type: 'times' })}>
                    <Clock3 size={20} strokeWidth={2.6} aria-hidden="true" />
                    {text.roster.times.open}
                  </button>
                )}
                {blocks.length > 0 && missing.length > 0 && <p className="leading-snug text-muted">{text.roster.times.without(missing.map((item) => item.name).join(', '))}</p>}
              </div>
            )}
          </div>

          {block ? (
            <ServicePanel
              name={block.name}
              puppet={false}
              className="mt-5"
              head={
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                  <h2 className="text-xl leading-tight">{text.roster.serviceAt(block.name, dotted(block.time))}</h2>
                  <p className="flex flex-wrap gap-2">
                    <OpenCount count={whole ? sundays.reduce((sum, item) => sum + board.open(block, item.day), 0) : board.open(block, day.day)} />
                    {block.team && <Tag>{block.team}</Tag>}
                  </p>
                </div>
              }
            >
              {whole ? <MonthTable days={sundays} board={board} block={block} /> : <Tasks board={board} block={block} day={day} onPick={editable ? (row) => pick(block, row, day) : null} />}
            </ServicePanel>
          ) : (
            <p className="py-10 text-center font-bold text-muted">{text.roster.empty}</p>
          )}
          {editable && (
            <div className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-3">
              {block && !whole && !day.special && (
                <button type="button" className={QUIET} onClick={() => setOpen({ type: 'copy' })}>
                  <CopyPlus size={20} strokeWidth={2.6} aria-hidden="true" />
                  {text.roster.copy}
                </button>
              )}
              <Link to={format} className={QUIET}>
                <Settings2 size={20} strokeWidth={2.6} aria-hidden="true" />
                {day.special ? text.roster.specialFormat(day.title ?? text.roster.special) : text.roster.format.open}
              </Link>
              {roster.publishedAt && month >= today.slice(0, 7) && <div className="px-1 max-sm:w-full sm:ml-auto"><PublishedSince at={roster.publishedAt} /></div>}
            </div>
          )}
        </>
      )}

      {open?.type === 'cell' && <CellSheet board={board} month={month} block={open.block} row={open.row} day={open.day.day} onClose={close} />}
      {open?.type === 'day' && <DaySheet roster={roster} day={day} onClose={close} />}
      {open?.type === 'times' && <TimesSheet roster={roster} day={day} onClose={close} />}
      {open?.type === 'copy' && block && <CopySheet roster={roster} block={block} day={day.day} onClose={close} />}
      {sharing && block && <ShareSheet roster={roster} board={board} month={month} blocks={blocks} block={block} day={day} onClose={onShared} />}
    </>
  )
}

function DateTile({ day, today, active, onClick }: { day: RosterDay; today: boolean; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-15 min-w-14 flex-1 flex-col items-center justify-center rounded-[1.4rem] px-1 py-2 leading-tight sm:px-3 lg:max-w-32 ${choiceLook(active)}`}
    >
      <span className={`text-sm leading-tight font-bold text-balance ${active ? '' : 'text-muted'}`}>{day.special && day.title ? day.title : today ? text.roster.today : formatLongDate(day.day).split(',')[0]} </span>
      <span className="font-display text-base leading-tight font-bold whitespace-nowrap min-[360px]:text-lg sm:text-xl">{formatShortDate(day.day)}</span>
    </button>
  )
}

/** Ringkas nama ibadah berulang di lencana kecil, misalnya "Ibadah Reguler II" -> "Reguler II". */
const shortService = (name: string) => name.replace(/^Ibadah\s+/i, '').replace(/\bEnglish Service\b/i, 'English')
const shortServiceList = (services: string[]) =>
  services.length > 2 ? `${services.slice(0, 2).map(shortService).join(', ')} +${services.length - 2}` : services.map(shortService).join(', ')

/** Dress code dan yang izin. Izin bisa sehari penuh atau hanya ibadah tertentu. */
function DayInfo({ day, blocks, board, onEdit }: { day: RosterDay; blocks: RosterBlock[]; board: Board; onEdit: (() => void) | null }) {
  const { dressCode } = day
  const blockMap = new Map(blocks.map((item) => [item.id, item]))
  const perHelper = new Map<string, string[]>()
  for (const item of day.blockLeaves ?? []) {
    if (day.leaves.includes(item.helperId)) continue
    const block = blockMap.get(item.blockId)
    if (!block) continue
    perHelper.set(item.helperId, [...(perHelper.get(item.helperId) ?? []), block.name])
  }
  const leaves = [
    ...day.leaves.map((id) => ({ id, name: board.nameOf(id), services: null as string[] | null })),
    ...[...perHelper.entries()].map(([id, services]) => ({ id, name: board.nameOf(id), services })),
  ].sort((a, b) => a.name.localeCompare(b.name))
  const many = leaves.length > 2
  const filled = Boolean(dressCode || leaves.length > 0)
  return (
    <section aria-label={formatLongDate(day.day)} className={filled || onEdit ? 'mt-4 flex flex-wrap items-start gap-x-3 lg:gap-x-8' : ''}>
      {/* Tanggalnya sudah menyala tepat di atasnya, jadi judul ini hanya untuk pembaca layar. */}
      <h2 className="sr-only">{day.special && day.title ? `${day.title}, ${formatLongDate(day.day)}` : formatLongDate(day.day)}</h2>
      {filled && (
        <dl className="contents">
          {dressCode && <DayLine icon={<Shirt dressCode={dressCode} className="size-7" />} label={text.roster.dressCode} className="flex-1 lg:flex-none">{dressCode}</DayLine>}
          {leaves.length > 0 && (
            <DayLine icon={<CalendarOff size={20} strokeWidth={2.4} />} label={text.roster.leaves} className={many ? 'order-1 basis-full max-sm:flex-wrap max-sm:*:last:basis-full' : dressCode ? 'max-lg:order-1 max-lg:basis-full lg:flex-1' : 'flex-1'}>
              <ul className="flex flex-wrap gap-2">
                {leaves.map(({ id, name, services }) => (
                  <li key={id} className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-field py-1 pr-3 pl-1.5 text-[0.95rem] leading-tight">
                    <Avatar id={id} name={name} size={26} />
                    <span className="truncate font-semibold">{name}</span>
                    {services && (
                      <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-xs leading-tight font-bold text-primary">
                        {shortServiceList(services)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </DayLine>
          )}
        </dl>
      )}
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={filled ? text.roster.editDay : undefined} className={`${QUIET} shrink-0 ${filled ? 'ml-auto max-lg:size-11 max-lg:justify-center max-lg:px-0' : ''}`}>
          <Pencil size={18} strokeWidth={2.6} aria-hidden="true" />
          <span className={filled ? 'max-lg:hidden' : ''}>{filled ? text.roster.editDay : text.roster.fillDay}</span>
        </button>
      )}
    </section>
  )
}

const Tag = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-sheet px-2.5 text-[0.95rem] leading-tight font-bold">{children}</span>
)
const OpenCount = ({ count }: { count: number }) => {
  const Icon = count > 0 ? CircleAlert : CheckCircle2
  return (
    <Tag>
      <Icon size={17} strokeWidth={2.8} aria-hidden="true" className={`shrink-0 ${count > 0 ? 'text-warn' : 'text-success'}`} />
      <span className={count > 0 ? 'text-warn' : 'text-success'}>{text.roster.open(count)}</span>
    </Tag>
  )
}

const Names = ({ items, faces = false }: { items: Assigned[]; faces?: boolean }) =>
  items.length === 0 ? (
    <span className="font-bold text-warn">{text.roster.notFilled}</span>
  ) : (
    items.map((item, i) => (
      <span key={i} className={faces ? 'flex items-center gap-2.5 not-first:mt-2' : 'block'}>
        {faces && <Avatar id={item.helperId ?? item.name} name={item.name} size={32} />}
        <span className="min-w-0">
          <span className="font-bold"><Highlight>{item.name}</Highlight></span>
          {item.problems.length > 0 && (
            <span className="block text-sm leading-tight font-bold text-danger first-letter:uppercase">{item.problems.map(problemText).join(', ')}</span>
          )}
        </span>
      </span>
    ))
  )

const TaskName = ({ row }: { row: RosterRow }) => (
  <>
    <span className="block leading-tight font-bold"><Highlight>{row.name}</Highlight></span>
    {(row.removed || row.note) && (
      <span className="mt-1 block text-sm leading-tight text-muted">{row.removed ? text.roster.retired : row.note}</span>
    )}
  </>
)

/** Yang bisa diubah selalu punya tanda di ujung barisnya: pensil kalau sudah ada namanya, Isi kalau masih kosong. */
function TaskLine({ row, items, onPick }: { row: RosterRow; items: Assigned[]; onPick: (() => void) | null }) {
  const look = 'flex min-h-17 w-full items-center gap-3 px-4 py-4 text-left'
  const content = (
    <span className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-3 sm:flex-row sm:items-center">
      <span className="shrink-0 sm:w-[42%]"><TaskName row={row} /></span>
      <span className="min-w-0 flex-1 leading-tight"><Names items={items} faces /></span>
    </span>
  )
  return (
    <li>
      {onPick && !row.removed ? (
        <button type="button" onClick={onPick} className={`${look} transition-colors hover:bg-canvas active:bg-canvas`}>
          {content}
          <span aria-hidden="true" className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border-2 border-outline bg-field font-bold ${items.length > 0 ? 'w-9' : 'px-3'}`}>
            {items.length > 0 ? <Pencil size={17} strokeWidth={2.6} className="text-primary" /> : <><Plus size={17} strokeWidth={3.2} className="text-primary" />{text.roster.fill}</>}
          </span>
        </button>
      ) : (
        <div className={look}>{content}</div>
      )}
    </li>
  )
}

const LIST = 'divide-y divide-line overflow-hidden rounded-[1.25rem] bg-sheet'

/** Satu tanggal, satu ibadah. Di laptop bagiannya mengalir ke dua kolom, dibaca dari atas ke bawah lalu ke kanan. */
function Tasks({ board, block, day, onPick }: { board: Board; block: RosterBlock; day: RosterDay; onPick: ((row: RosterRow) => void) | null }) {
  const rows = block.rows.filter((row) => !row.removed || board.assigned(block, row, day.day).length > 0)
  return (
    <div className="-mb-7 gap-x-4 xl:columns-2">
      {sectionsOf(rows).map((section) => (
        <section key={section.name} aria-label={section.name} className="break-inside-avoid pb-7">
          <h3 className="mb-2.5 px-1.5 text-lg leading-tight text-(--on-tint)">{section.name}</h3>
          <ul className={LIST}>
            {section.rows.map((row) => <TaskLine key={row.id} row={row} items={board.assigned(block, row, day.day)} onPick={onPick && (() => onPick(row))} />)}
          </ul>
        </section>
      ))}
    </div>
  )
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
            <ServicePanel key={block.id} name={block.name} head={<ServiceTitle time={block.time} name={block.name} />}>
              <ul className={LIST}>
                {here.filter((cell) => cell.block.id === block.id).map(({ row, items }) => (
                  <TaskLine key={row.id} row={row} items={items} onPick={onPick && (() => onPick(block, row, day))} />
                ))}
              </ul>
            </ServicePanel>
          ))}
        </div>
      </section>
    )
  })
}

/** Laptop: satu ibadah selama sebulan. Hanya untuk dibaca dan dibandingkan, jadi tidak ada yang bisa ditekan. */
const MonthTable = ({ days, board, block }: { days: RosterDay[]; board: Board; block: RosterBlock }) => (
  <div className="overflow-x-auto rounded-[1.25rem] bg-sheet pb-2">
    <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `${10 + 7.5 * days.length}rem` }}>
      <thead>
        <tr>
          <th scope="col" className="sticky left-0 w-40 bg-sheet xl:w-48 px-5 py-3 align-bottom font-bold text-muted">{text.roster.task}</th>
          {days.map((item) => (
            <th key={item.day} scope="col" className="px-3 py-3 align-bottom">
              <span className="block font-display text-xl leading-tight font-bold">{formatShortDate(item.day)}</span>
              {board.timeOn(block, item.day) !== block.time && <span className="block text-sm leading-tight font-bold">{dotted(board.timeOn(block, item.day) ?? text.roster.times.off)}</span>}
              {item.dressCode && <span className="block text-sm leading-tight font-normal text-muted">{item.dressCode}</span>}
            </th>
          ))}
        </tr>
      </thead>
      {sectionsOf(block.rows).map((section) => (
        <tbody key={section.name}>
          <tr>
            <th scope="rowgroup" colSpan={days.length + 1} className="border-t-2 border-line px-5 pt-4 pb-1.5 font-display text-lg leading-tight font-bold text-(--on-tint)">{section.name}</th>
          </tr>
          {section.rows.map((row, i) => (
            <tr key={row.id} className={i % 2 === 0 ? 'bg-(--stripe)' : 'bg-sheet'} style={{ '--stripe': 'color-mix(in srgb, var(--tint) 30%, var(--sheet))' } as CSSProperties}>
              <th scope="row" className="sticky left-0 bg-inherit px-5 py-2.5 leading-tight font-normal text-muted">{row.name}</th>
              {days.map((item) => {
                const items = board.assigned(block, row, item.day)
                return <td key={item.day} className="px-3 py-2.5 leading-snug">{board.timeOn(block, item.day) !== null && (!row.removed || items.length > 0) && <Names items={items} />}</td>
              })}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  </div>
)

function CellSheet({ board, month, block, row, day, onClose }: { board: Board; month: string; block: RosterBlock; row: RosterRow; day: string; onClose: () => void }) {
  // Urutannya ditahan selama lembar ini terbuka, supaya nama tidak berpindah saat data diambil ulang.
  const [candidates] = useState(() => board.candidates(block, row, day))
  const [current] = useState(() => board.assigned(block, row, day))
  const [picked, setPicked] = useState(() => current.flatMap((item) => item.helperId ?? []))
  const [others, setOthers] = useState(() => current.filter((item) => !item.helperId).map((item) => item.name).join(', '))
  const [query, setQuery] = useState('')
  const save = useSetCell(month)
  const form = useId()
  const found = candidates.filter((item) => matchesHelper(item.person, query))
  const groups = [
    { label: block.team ?? '', items: found.filter((item) => item.team) },
    { label: block.team ? text.roster.picker.rest : text.roster.picker.everyone, items: found.filter((item) => !item.team) },
  ].filter((group) => group.items.length > 0)
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]))
  return (
    <Sheet title={row.name} onClose={onClose}>
      <p className="text-muted">{text.roster.picker.about(block.name, formatLongDate(day))}</p>
      <div className="mt-4">
        {candidates.length > 0 ? <SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} /> : <p className="font-bold text-warn">{text.roster.picker.nobody}</p>}
      </div>
      {candidates.length > 0 && found.length === 0 && <p className="py-6 text-center font-bold text-muted">{text.roster.picker.none}</p>}
      <Searched query={query}>{groups.map((group) => (
        <fieldset key={group.label} className="mt-4">
          <legend className="font-bold text-muted">{group.label}</legend>
          {group.items.map((item) => (
            <Option key={item.person.id} item={item} block={block} checked={picked.includes(item.person.id)} onChange={() => toggle(item.person.id)} />
          ))}
        </fieldset>
      ))}</Searched>
      <div className="mt-4">
        <NameField
          form={form}
          label={text.roster.picker.other}
          placeholder={text.examples.people}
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
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </SheetBar>
    </Sheet>
  )
}

function Option({ item, block, checked, onChange }: { item: Candidate; block: RosterBlock; checked: boolean; onChange: () => void }) {
  const { person, times, here, problems } = item
  return (
    <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ${checked ? 'bg-primary-soft' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="checkbox" />
      <span className="min-w-0">
        <span className="block leading-tight font-bold"><Highlight>{person.name}</Highlight></span>
        <span className="block text-sm leading-tight text-muted">
          {calledAs(person) && <><CalledName>{calledAs(person)!}</CalledName>, </>}
          {[text.roster.picker.times(times), ...person.teams.filter((team) => team !== block.team).map((team) => team.replaceAll(' ', '\u00a0'))].join(', ')}
        </span>
        {here.length > 0 && <span className="block text-sm leading-tight text-muted">{text.roster.picker.here(here.join(', '))}</span>}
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
  const [leaves, setLeaves] = useState(day.leaves)
  const [blockLeaves, setBlockLeaves] = useState(day.blockLeaves ?? [])
  const [checked, setChecked] = useState(false)
  const toast = useToast()
  const blocks = useMemo(() => blocksOn(roster, day), [roster, day])
  const save = useAction((api, input: Omit<RosterDay, 'special'>) => api.saveDay(input))
  const titleError = day.special && title.trim() === '' ? text.roster.specialMissing : null
  const blockLeaveIds = new Set(blockLeaves.map((item) => item.helperId))
  const people = roster.people.filter((person) => person.active || day.leaves.includes(person.id) || blockLeaveIds.has(person.id))
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (titleError || save.isPending) return
    save.mutate(
      { day: day.day, title: day.special ? title : null, dressCode, leaves, blockLeaves },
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
        {day.special && <NameField label={text.roster.specialTitle} placeholder={text.examples.special} kind="hal" value={title} onValue={setTitle} error={checked ? titleError : null} />}
        <TextField label={text.roster.dressCode} placeholder={text.examples.dressCode} value={dressCode} onChange={(event) => setDressCode(event.target.value)} />
        <LeavePicker
          people={people}
          blocks={blocks}
          fullLeaves={leaves}
          blockLeaves={blockLeaves}
          onChange={(nextFull, nextBlocks) => {
            setLeaves(nextFull)
            setBlockLeaves(nextBlocks)
          }}
        />
        <SheetBar error={save.error}>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? text.saving : text.save}</Button>
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
        </SheetBar>
      </form>
    </Sheet>
  )
}

/** Satu gulungan dengan lembarnya. Ringkasan lencana di atas pencarian, dan pilihan ibadah dibuka satu per satu supaya ringkas. */
function LeavePicker({
  people,
  blocks,
  fullLeaves,
  blockLeaves,
  onChange,
}: {
  people: Roster['people']
  blocks: RosterBlock[]
  fullLeaves: string[]
  blockLeaves: NonNullable<RosterDay['blockLeaves']>
  onChange: (fullLeaves: string[], blockLeaves: NonNullable<RosterDay['blockLeaves']>) => void
}) {
  // Urutannya ditahan selama lembar ini terbuka, supaya nama tidak berpindah waktu dicentang.
  const [saved] = useState(() => new Set([...fullLeaves, ...blockLeaves.map((item) => item.helperId)]))
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const found = people
    .filter((person) => matchesHelper(person, query))
    .sort((a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)))

  const selectedBlocksFor = (id: string) => blockLeaves.filter((item) => item.helperId === id).map((item) => item.blockId)

  const awayItems = people
    .filter((person) => fullLeaves.includes(person.id) || blockLeaves.some((item) => item.helperId === person.id))
    .map((person) => {
      const isFull = fullLeaves.includes(person.id)
      const services = isFull
        ? []
        : blocks.filter((b) => blockLeaves.some((item) => item.helperId === person.id && item.blockId === b.id)).map((b) => b.name)
      return { person, isFull, services }
    })

  const toggleHelper = (id: string, checked: boolean) => {
    if (checked) {
      onChange([...new Set([...fullLeaves, id])], blockLeaves.filter((item) => item.helperId !== id))
      if (blocks.length > 1) setOpenId(id)
    } else {
      onChange(
        fullLeaves.filter((item) => item !== id),
        blockLeaves.filter((item) => item.helperId !== id),
      )
      if (openId === id) setOpenId(null)
    }
  }

  const pickFullDay = (id: string) => {
    onChange([...new Set([...fullLeaves, id])], blockLeaves.filter((item) => item.helperId !== id))
  }

  const toggleBlock = (id: string, blockId: string) => {
    const isFull = fullLeaves.includes(id)
    const restBlocks = blockLeaves.filter((item) => item.helperId !== id)
    if (isFull) {
      // Dari sehari penuh, pilih satu ibadah langsung jadi izin khusus ibadah itu.
      onChange(fullLeaves.filter((item) => item !== id), [...restBlocks, { helperId: id, blockId }])
      return
    }
    const current = selectedBlocksFor(id)
    const next = current.includes(blockId) ? current.filter((item) => item !== blockId) : [...current, blockId]
    if (next.length === 0) {
      onChange(fullLeaves, restBlocks)
      if (openId === id) setOpenId(null)
      return
    }
    if (blocks.length > 0 && blocks.every((b) => next.includes(b.id))) {
      onChange([...new Set([...fullLeaves, id])], restBlocks)
      return
    }
    onChange(fullLeaves, [...restBlocks, ...next.map((bId) => ({ helperId: id, blockId: bId }))])
  }

  return (
    <fieldset>
      <div className="mb-2 flex items-center justify-between gap-2">
        <legend className="font-bold">{text.roster.leaveTitle}</legend>
        {awayItems.length > 0 && (
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-sm font-bold text-primary">
            {text.helpers.count(awayItems.length)}
          </span>
        )}
      </div>
      {awayItems.length > 0 && (
        <div role="status" className="mb-2.5 flex flex-wrap gap-1.5 rounded-2xl bg-tile p-2.5">
          {awayItems.map(({ person, isFull, services }) => (
            <span
              key={person.id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-field py-1 pr-1 pl-2.5 text-sm leading-tight"
            >
              <button
                type="button"
                onClick={() => {
                  if (query) setQuery('')
                  if (blocks.length > 1) setOpenId((now) => (now === person.id ? null : person.id))
                }}
                className="inline-flex min-w-0 items-center gap-1.5 text-left"
              >
                <span className="truncate font-bold">{person.name}</span>
                {!isFull && services.length > 0 && (
                  <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">
                    {shortServiceList(services)}
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-label={text.roster.removeLeave(person.name)}
                onClick={() => toggleHelper(person.id, false)}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
              >
                <X size={14} strokeWidth={3} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      <SearchField label={text.helpers.searchLabel} value={query} onChange={setQuery} />
      {found.length === 0 ? (
        <p className="py-6 text-center font-bold text-muted">{text.roster.picker.none}</p>
      ) : (
        <div className="mt-2.5 divide-y divide-line overflow-hidden rounded-2xl border-2 border-outline bg-field">
          <Searched query={query}>{found.map(({ id, name, nickname }) => {
            const isFull = fullLeaves.includes(id)
            const pickedBlocks = selectedBlocksFor(id)
            const isAway = isFull || pickedBlocks.length > 0
            const expanded = isAway && blocks.length > 1 && openId === id
            const pickedNames = blocks.filter((b) => pickedBlocks.includes(b.id)).map((b) => b.name)
            const scopeLabel = isFull
              ? text.roster.leaveFullDay
              : pickedNames.length === 1
                ? shortService(pickedNames[0]!)
                : text.roster.leaveCount(pickedNames.length)
            return (
              <div key={id} className={isAway ? 'bg-primary-soft/45' : ''}>
                <div className="flex min-h-13 items-center gap-2 px-3 py-1.5">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 font-bold">
                    <input type="checkbox" checked={isAway} onChange={(event) => toggleHelper(id, event.target.checked)} className="checkbox" />
                    <Avatar id={id} name={name} size={32} />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate"><Highlight>{name}</Highlight></span>
                      {calledAs({ name, nickname }) && <span className="block truncate text-xs font-semibold text-muted"><CalledName>{calledAs({ name, nickname })!}</CalledName></span>}
                    </span>
                  </label>
                  {isAway && blocks.length > 1 && (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={text.roster.pickLeaveScope(name)}
                      onClick={() => setOpenId(expanded ? null : id)}
                      className={`inline-flex min-h-8 max-w-36 shrink-0 items-center gap-1 rounded-full border-2 px-2.5 py-0.5 text-xs font-bold transition-colors ${
                        isFull ? 'border-outline bg-field text-muted hover:bg-canvas' : 'border-primary bg-field text-primary'
                      }`}
                    >
                      <span className="truncate">{scopeLabel}</span>
                      <ChevronDown size={14} strokeWidth={3} aria-hidden="true" className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {expanded && (
                  <div role="group" aria-label={text.roster.leaveScope(name)} className="grid grid-cols-2 gap-1.5 px-3 pt-0.5 pb-3 sm:pl-12">
                    <button
                      type="button"
                      aria-pressed={isFull}
                      onClick={() => pickFullDay(id)}
                      className={`col-span-2 flex min-h-9 items-center justify-center rounded-xl px-3 py-1.5 text-xs font-bold ${choiceLook(isFull)}`}
                    >
                      {text.roster.leaveFullDay}
                    </button>
                    {blocks.map((block) => {
                      const picked = !isFull && pickedBlocks.includes(block.id)
                      return (
                        <button
                          key={block.id}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleBlock(id, block.id)}
                          className={`flex min-h-9 items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-xs leading-tight font-bold ${choiceLook(picked)}`}
                        >
                          <span className="truncate">{shortService(block.name)}</span>{' '}
                          <span className={`shrink-0 tabular-nums ${picked ? 'text-primary' : 'text-muted'}`}>{dotted(block.time)}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}</Searched>
        </div>
      )}
    </fieldset>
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
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </SheetBar>
    </Sheet>
  )
}
