import { Check, CircleAlert, FileCheck2, RotateCcw, UserPlus, type LucideIcon } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded } from '../components/data'
import { ListBar, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { BackButton } from '../components/form'
import { Blank, Frame } from '../components/Frame'
import { LongList } from '../components/LongList'
import { Avatar, Button, Dismiss, keyStyle, QUIET, Sheet, tabLook, TRACK } from '../components/ui'
import { branch } from '../config/current'
import type { KidSummary, Method, Service } from '../data/api'
import { useAttendance, useRecorder, type AttendResult, type ListedKid } from '../data/attendance'
import { useStuck } from '../data/outbox'
import { useData, useKidIndex, useKids, useNow } from '../data/provider'
import { attendanceWindow, recordedLate, serviceStatus } from '../domain/attendance'
import { kidIdFromQr, matchesSearch } from '../domain/kid'
import { attendFields, nameSort } from '../domain/lists'
import { hasReport } from '../domain/service-report'
import { formatClock, formatLongDate, toInstant } from '../domain/time'
import { feedback, prepareSound } from '../lib/feedback'
import { useWide } from '../lib/wide'
import { errorText } from '../lib/connection'
import { lowerFirst, text } from '../text/id'
import { AttendList, CheckedIn, KidMeta, type Person } from './AttendList'
import { CompleteKid, hasNotices, KidNotices } from './KidNotices'
import type { FromAttend } from './KidForm'
import { ScanPanel } from './ScanPanel'

type Tab = 'scan' | 'search' | 'list'
const UNDO_MS = 6000
/** Ketukan kedua pada nama yang sama dalam jeda ini dianggap tidak sengaja. */
const DOUBLE_TAP_MS = 500
/** AB-6 */
const HAS_SCAN = branch.features.scan
const FIRST_TAB: Tab = HAS_SCAN ? 'scan' : 'search'

export function Attend() {
  const { serviceId = '' } = useParams()
  const query = useAttendance(serviceId)
  return (
    <Loaded page query={query}>
      {(data) =>
        data ? (
          <Attending key={data.service.id} {...data} />
        ) : (
          <Blank>
            <h1 className="text-2xl leading-tight">{text.attend.gone}</h1>
            <Link to="/" className="key mt-5" style={keyStyle('primary')}>{text.attend.toToday}</Link>
          </Blank>
        )
      }
    </Loaded>
  )
}

function Attending({ service, present }: { service: Service; present: ListedKid[] }) {
  const status = serviceStatus(service, useNow())
  const merged = service.mergedInto ?? null
  const isAdmin = useSession().role === 'superadmin'
  // AB-15: setelah ditutup, absennya bisa dibuka lagi untuk yang terlewat. KG-13: yang digabung tidak menerima absen.
  const [adding, setAdding] = useState(false)
  const canAdd = status === 'ended' && !service.locked && !merged
  const late = adding && canAdd
  const open = !merged && ((status === 'live' && !service.locked) || late)
  const recorder = useRecorder(service.id, (kidId, answer) => {
    const shown = result?.value
    const changed = shown && 'kidId' in shown && shown.kidId === kidId && shown.kind !== answer.kind
    if (changed || answer.kind === 'failed') show(answer)
  }, late)
  const { waiting } = useStuck()

  const [chosen, setTab] = useState<Tab>(FIRST_TAB)
  const wide = useWide()
  const tab = !open ? 'list' : wide && chosen === 'list' ? FIRST_TAB : chosen
  const [result, setResult] = useState<{ value: AttendResult; key: number } | null>(null)
  const [cancelling, setCancelling] = useState<Person | null>(null)
  const [completing, setCompleting] = useState<KidSummary | null>(null)
  const kids = useKidIndex()
  const { opensAt, closesAt } = attendanceWindow(service)
  const lastTap = useRef({ kidId: '', at: -DOUBLE_TAP_MS })

  const show = (value: AttendResult) => {
    setResult({ value, key: performance.now() })
    feedback(value.kind === 'recorded' ? 'success' : value.kind === 'already' ? 'repeat' : 'error')
  }
  const record = async (kidId: string, method: Method) => {
    const value = await recorder.record(kidId, method)
    if (value) show(value)
  }
  useEffect(() => {
    prepareSound()
    window.addEventListener('pointerdown', prepareSound)
    return () => window.removeEventListener('pointerdown', prepareSound)
  }, [])
  const tap = (kid: Person, here: boolean) => {
    const at = performance.now()
    const repeated = lastTap.current.kidId === kid.kidId && at - lastTap.current.at < DOUBLE_TAP_MS
    lastTap.current = { kidId: kid.kidId, at }
    if (repeated) return
    if (here) setCancelling(kid)
    else void record(kid.kidId, 'Manual')
  }
  const latestTap = useRef(tap)
  latestTap.current = tap
  const onTap = useCallback((kid: Person, here: boolean) => latestTap.current(kid, here), [])
  const attended = useMemo(() => new Map(present.map((item) => [item.kidId, item])), [present])
  const undo = async (kidId: string) => {
    setResult(null)
    const problem = await recorder.cancel(kidId)
    if (problem?.kind === 'failed') show({ ...problem, cancelling: true })
  }

  const tabs: { id: Tab; label: string }[] = [
    ...(HAS_SCAN ? [{ id: 'scan' as const, label: text.attend.tabScan }] : []),
    { id: 'search', label: text.attend.tabSearch },
    { id: 'list', label: text.attend.tabList },
  ]
  const notices = (kidId: string) => {
    // Saat absen susulan anaknya sudah pulang, jadi tidak ada yang bisa ditanyai.
    const kid = late ? undefined : kids.get(kidId)
    return kid && <KidNotices kid={kid} onComplete={setCompleting} />
  }
  // Di Cari Nama pengingatnya ada di baris anaknya, jadi tidak menutupi daftar.
  const about = tab === 'scan' && !late && result && 'kidId' in result.value && hasNotices(kids.get(result.value.kidId)) ? result.value.kidId : null
  const banner = result && (
    <ResultBanner
      key={result.key}
      result={result.value}
      service={service}
      notices={about && notices(about)}
      unsent={waiting.some((item) => 'kidId' in result.value && item.kidId === result.value.kidId)}
      onUndo={(kidId) => void undo(kidId)}
      onSearch={() => setTab('search')}
      onExpire={() => setResult((current) => (current?.key === result.key ? null : current))}
    />
  )
  const list = (side = false) => (
    <AttendList service={service} present={present} ended={status === 'ended'} onCancel={service.locked ? null : setCancelling} side={side} />
  )

  return (
    <Frame
      className="flex flex-col"
      head={
        <header className="flex min-h-13 items-center gap-2">
          <BackButton fallback="/" />
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-2xl leading-tight font-extrabold lg:text-[2rem]">{service.name}</h1>
            <p className="font-bold text-muted">
              {formatClock(toInstant(service.date, service.time))}, {lowerFirst(text.today.attended({ present: present.length, incomplete: service.incomplete, mergedInto: merged }))}
            </p>
          </div>
          {branch.features.serviceReport && isAdmin && hasReport(service.name) && (
            <Link to={`/kegiatan/${service.id}/laporan`} aria-label={text.serviceReport.title} className={`${QUIET} shrink-0`}>
              <FileCheck2 size={20} strokeWidth={2.6} aria-hidden="true" className="max-sm:hidden" />
              {text.serviceReport.short}
            </Link>
          )}
        </header>
      }
    >
      {(!open || late) && (
        <div className="mb-3 flex items-center gap-3 rounded-3xl bg-warn-soft px-4 py-3 text-ink">
          <p className="min-w-0 flex-1 leading-snug font-bold">
            {merged
              ? text.attend.merged(merged.name)
              : late
                ? text.attend.late.about(formatLongDate(service.date))
                : service.locked
                  ? text.attend.locked(service.scope)
                  : status === 'ended'
                    ? text.attend.closed(formatClock(closesAt))
                    : text.attend.upcoming(formatClock(opensAt))}
          </p>
          {merged && (
            <Link to={`/absen/${merged.id}`} className={`${QUIET} shrink-0`}>
              {text.attend.openMerged}
            </Link>
          )}
          {canAdd && (
            <button
              type="button"
              className={`${QUIET} shrink-0`}
              onClick={() => {
                setAdding(!late)
                setTab('search')
                setResult(null)
              }}
            >
              {late ? text.attend.late.done : text.attend.late.open}
            </button>
          )}
        </div>
      )}

      <div className={`flex-1 ${open ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8' : ''}`}>
        <div>
          {open && (
            <div role="tablist" className={`mb-4 flex gap-1 rounded-full ${TRACK} ${HAS_SCAN ? '' : 'lg:hidden'}`}>
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`min-h-11 flex-1 rounded-full text-sm sm:text-base ${item.id === 'list' ? 'lg:hidden' : ''} ${tabLook(tab === item.id)}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {tab === 'scan' && (
            <ScanPanel
              service={service}
              banner={banner}
              present={present}
              notices={notices}
              onCode={(code) => void record(kidIdFromQr(code), 'Scan QR')}
              onSearch={() => setTab('search')}
            />
          )}
          {tab === 'search' && (
            <SearchPanel
              banner={banner}
              service={service}
              busy={recorder.busy}
              attended={attended}
              onTap={onTap}
              onComplete={late ? undefined : setCompleting}
              late={late}
            />
          )}
          {tab === 'list' && (
            <div>
              {banner && <div className="mb-5">{banner}</div>}
              {list()}
            </div>
          )}
        </div>
        {open && wide && <aside>{list(true)}</aside>}
      </div>

      {completing && <CompleteKid key={completing.id} kid={completing} onClose={() => setCompleting(null)} />}
      {cancelling && (
        <Sheet title={text.attend.cancelTitle(cancelling.name.split(' ')[0]!)} onClose={() => setCancelling(null)}>
          <p className="mt-2 text-lg text-muted">{branch.features.points ? text.attend.cancelBodyPoints : text.attend.cancelBody}</p>
          <div className="mt-6 grid gap-3">
            <Button
              tone="danger"
              onClick={() => {
                void undo(cancelling.kidId)
                setCancelling(null)
              }}
            >
              {text.attend.cancelYes}
            </Button>
            <Dismiss onClick={() => setCancelling(null)}>{text.attend.cancelNo}</Dismiss>
          </div>
        </Sheet>
      )}
    </Frame>
  )
}

function ResultBanner({
  result,
  service,
  notices,
  unsent,
  onUndo,
  onSearch,
  onExpire,
}: {
  result: AttendResult
  service: Service
  /** Selama masih ada pengingat, hasilnya tetap terlihat sampai anak berikutnya absen. */
  notices: ReactNode
  unsent: boolean
  onUndo: (kidId: string) => void
  onSearch: () => void
  onExpire: () => void
}) {
  const expire = useRef(onExpire)
  expire.current = onExpire
  const stays = Boolean(notices)
  useEffect(() => {
    if (stays) return
    const timer = setTimeout(() => expire.current(), UNDO_MS)
    return () => clearTimeout(timer)
  }, [stays])
  const box = useRef<HTMLDivElement>(null)
  // Kameranya mengisi sebagian besar layar, jadi pengingat di bawahnya dibawa sampai terlihat utuh.
  useEffect(() => {
    if (stays) box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [stays])

  const late = 'at' in result && recordedLate(service, result.at)
  const copy = text.attend
  let look: { tone: string; icon: LucideIcon; title: string; body: string; action?: ReactNode }
  if (result.kind === 'unknown') {
    look = {
      tone: 'bg-danger-soft text-danger',
      icon: CircleAlert,
      title: result.code ? text.attend.unknown : text.attend.notCard,
      body: result.code ? text.attend.unknownBody(result.code) : text.attend.notCardBody,
      action: (
        <Button tone="danger" className="px-4 text-base" onClick={onSearch}>
          {text.attend.tabSearch}
        </Button>
      ),
    }
  } else if (result.kind === 'failed') {
    look = {
      tone: 'bg-danger-soft text-danger',
      icon: CircleAlert,
      title: result.cancelling ? text.attend.stillPresent(result.name) : result.name ? text.attend.failedFor(result.name) : text.attend.failed,
      body: errorText(result.code),
    }
  } else if (result.kind === 'recorded') {
    look = {
      tone: 'bg-success-soft text-success',
      icon: Check,
      title: result.name,
      body: late
        ? unsent ? copy.late.recordedUnsent : copy.late.recorded
        : unsent ? copy.recordedUnsent(formatClock(result.at)) : copy.recorded(formatClock(result.at)),
      action: (
        <Button tone="plain" className="px-4 text-base" onClick={() => onUndo(result.kidId)}>
          <RotateCcw size={18} strokeWidth={3} aria-hidden="true" className="hidden sm:block" />
          {text.attend.undo}
        </Button>
      ),
    }
  } else {
    look = { tone: 'bg-warn-soft text-warn', icon: Check, title: result.name, body: late ? copy.late.already : copy.already(formatClock(result.at)) }
  }
  const Icon = look.icon
  return (
    <div ref={box} className="scroll-mb-5">
      <div role="status" className={`animate-pop rounded-3xl p-4 ${look.tone}`}>
        <div className={`flex items-center gap-3 ${stays ? '' : 'min-h-20'}`}>
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface">
            <Icon size={28} strokeWidth={3.4} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-display text-lg leading-tight font-bold sm:text-xl">{look.title}</p>
            <p className="text-[0.95rem] leading-snug font-semibold">{look.body}</p>
          </div>
          {look.action}
        </div>
        {stays && <div className="mt-3">{notices}</div>}
      </div>
    </div>
  )
}

const NO_KIDS: KidSummary[] = []
const SORTS = [nameSort<KidSummary>()]

function SearchPanel({
  service,
  banner,
  busy,
  attended,
  onTap,
  onComplete,
  late,
}: {
  service: Service
  banner: ReactNode
  busy: ReadonlySet<string>
  attended: ReadonlyMap<string, ListedKid>
  onTap: (kid: Person, here: boolean) => void
  /** Kosong: pengingat AB-13 dan AB-14 tidak ditampilkan. */
  onComplete?: (kid: KidSummary) => void
  late: boolean
}) {
  const { currentScope, today } = useData()
  const query = useKids(currentScope)
  const fields = useMemo(() => attendFields(today, branch.features.groups), [today])
  const tools = useList(query.data ?? NO_KIDS, { fields, sorts: SORTS, match: matchesSearch, local: true })
  const { shown } = tools
  const typed = tools.query.trim()
  // Yang dicari bisa juga ID, jadi yang ada angkanya tidak dibawa sebagai nama.
  const from: FromAttend = { serviceId: service.id, late, name: /\d/.test(typed) ? '' : typed }
  const add = typed && (
    <Link to="/anak/baru" state={from} className="key" style={keyStyle(shown.length === 0 ? 'primary' : 'plain')}>
      <UserPlus size={20} strokeWidth={3} aria-hidden="true" />
      {text.attend.addKid}
    </Link>
  )
  return (
    <div className="space-y-3">
      <ListBar tools={tools} count={text.kids.count} search={text.attend.searchLabel} quick={branch.features.groups ? 'grup' : undefined} />
      <Loaded query={query}>
        {() => {
          if (shown.length === 0) return <NoMatch tools={tools} action={add}>{typed ? text.attend.searchEmpty(typed) : text.kids.empty}</NoMatch>
          return (
            <Searched query={tools.search}><ul className="grid gap-2">
              <LongList items={shown}>
                {(kid) => {
                  const entry = attended.get(kid.id)
                  return <SearchRow key={kid.id} kid={kid} at={entry?.attendedAt} method={entry?.method} late={entry && recordedLate(service, new Date(entry.attendedAt))} busy={busy.has(kid.id)} onTap={onTap} onComplete={onComplete} />
                }}
              </LongList>
            </ul>{add && <div className="mt-4 text-center">{add}</div>}</Searched>
          )
        }}
      </Loaded>
      {banner && <div className="sticky bottom-4 z-10 drop-shadow-xl">{banner}</div>}
    </div>
  )
}

/** Hanya baris yang berubah yang digambar ulang, supaya ketukan berikutnya langsung ditanggapi. */
const SearchRow = memo(function SearchRow({ kid, at, method, late, busy, onTap, onComplete }: { kid: KidSummary; at?: string; method?: Method; late?: boolean; busy: boolean; onTap: (kid: Person, here: boolean) => void; onComplete?: (kid: KidSummary) => void }) {
  const here = at !== undefined
  return (
    <li className={`rounded-[1.75rem] [contain-intrinsic-size:auto_5.5rem] [content-visibility:auto] ${here ? 'bg-success-soft' : ''}`}>
      <button
        type="button"
        aria-pressed={here}
        aria-busy={busy}
        onClick={() => onTap({ kidId: kid.id, name: kid.name }, here)}
        className={`flex min-h-18 w-full items-center gap-3 rounded-[1.75rem] py-2.5 pr-4 pl-3 text-left ${here ? 'bg-success-soft' : 'bg-tile active:bg-primary-soft'}`}
      >
        <Avatar id={kid.id} name={kid.name} className={at ? 'ring-3 ring-sheet' : ''} />
        <span className="min-w-0 flex-1">
          <span className="block row-title"><Highlight>{kid.name}</Highlight></span>
          <KidMeta {...kid} />
        </span>
        {at && method && (late ? <span className="text-sm font-semibold text-muted">{text.attend.late.mark}</span> : <CheckedIn at={at} method={method} />)}
        <span
          aria-hidden="true"
          className={`inline-flex size-9 items-center justify-center rounded-full border-[3px] ${
            here ? 'animate-pop border-success bg-success text-on-face' : busy ? 'animate-pulse border-success bg-success-soft' : 'border-outline bg-field'
          }`}
        >
          {here && <Check size={22} strokeWidth={4} />}
        </span>
      </button>
      {here && onComplete && hasNotices(kid) && <div className="animate-pop px-3 pb-3"><KidNotices kid={kid} onComplete={onComplete} /></div>}
    </li>
  )
})
