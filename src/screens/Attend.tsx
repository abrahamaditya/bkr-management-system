import { ArrowLeft, Check, CircleAlert, FileCheck2, RotateCcw, Volume2, VolumeOff, type LucideIcon } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Loaded } from '../components/data'
import { ListBar, NoMatch, useList } from '../components/filter'
import { LongList } from '../components/LongList'
import { Avatar, Button, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { KidSummary, Method, Service } from '../data/api'
import { useAttendance, useRecorder, type AttendResult, type ListedKid } from '../data/attendance'
import { useStuck } from '../data/outbox'
import { useData, useKids, useNow } from '../data/provider'
import { attendanceWindow, serviceStatus } from '../domain/attendance'
import { kidIdFromQr, matchesSearch } from '../domain/kid'
import { attendFields, nameSort } from '../domain/lists'
import { hasReport } from '../domain/service-report'
import { formatClock, toInstant } from '../domain/time'
import { savePrefs, useDevicePrefs } from '../lib/device'
import { feedback, prepareSound } from '../lib/feedback'
import { useWide } from '../lib/wide'
import { errorText, text } from '../text/id'
import { AttendList, KidMeta, type Person } from './AttendList'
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
    <Loaded query={query}>
      {(data) =>
        data ? (
          <Attending key={data.service.id} {...data} />
        ) : (
          <div className="px-6 pt-20 text-center">
            <h1 className="text-2xl">{text.attend.gone}</h1>
            <Link to="/" className="key mt-5" style={keyStyle('primary')}>{text.attend.toToday}</Link>
          </div>
        )
      }
    </Loaded>
  )
}

function Attending({ service, present }: { service: Service; present: ListedKid[] }) {
  const status = serviceStatus(service, useNow())
  const open = status === 'live' && !service.locked
  const recorder = useRecorder(service.id, (kidId, answer) => {
    const shown = result?.value
    const changed = shown && 'kidId' in shown && shown.kidId === kidId && shown.kind !== answer.kind
    if (changed || answer.kind === 'failed') show(answer)
  })
  const { waiting } = useStuck()

  const [chosen, setTab] = useState<Tab>(FIRST_TAB)
  const wide = useWide()
  const tab = !open ? 'list' : wide && chosen === 'list' ? FIRST_TAB : chosen
  const { sound } = useDevicePrefs()
  const [result, setResult] = useState<{ value: AttendResult; key: number } | null>(null)
  const [cancelling, setCancelling] = useState<Person | null>(null)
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
  const presentIds = useMemo(() => new Set(present.map((item) => item.kidId)), [present])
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
  const banner = result && (
    <ResultBanner
      key={result.key}
      result={result.value}
      unsent={waiting.some((item) => 'kidId' in result.value && item.kidId === result.value.kidId)}
      onUndo={(kidId) => void undo(kidId)}
      onSearch={() => setTab('search')}
      onExpire={() => setResult((current) => (current?.key === result.key ? null : current))}
    />
  )
  const list = (searchable: boolean) => (
    <AttendList serviceId={service.id} present={present} ended={status === 'ended'} onCancel={service.locked ? null : setCancelling} searchable={searchable} />
  )

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-[env(safe-area-inset-top)] pb-6 lg:px-8">
      <header className="flex items-center gap-2 py-3">
        <Link to="/" aria-label={text.back} className="-ml-2 inline-flex size-12 items-center justify-center rounded-full hover:bg-line/60">
          <ArrowLeft size={28} strokeWidth={3} aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl leading-tight lg:text-2xl">{service.name}</h1>
          <p className="font-bold text-muted">
            {formatClock(toInstant(service.date, service.time))}, {text.today.present(present.length)}
          </p>
        </div>
        {branch.features.serviceReport && hasReport(service.name) && (
          <Link to={`/kegiatan/${service.id}/laporan`} aria-label={text.serviceReport.title} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary-soft px-3 font-bold text-primary">
            <FileCheck2 size={20} strokeWidth={2.6} aria-hidden="true" />
            {text.serviceReport.short}
          </Link>
        )}
        {open && (
          <button
            type="button"
            onClick={() => savePrefs({ sound: !sound })}
            aria-label={sound ? text.attend.soundOff : text.attend.soundOn}
            className="inline-flex size-12 items-center justify-center rounded-full text-muted hover:bg-line/60"
          >
            {sound ? <Volume2 size={24} strokeWidth={2.6} /> : <VolumeOff size={24} strokeWidth={2.6} />}
          </button>
        )}
      </header>

      {!open && (
        <p className="mb-3 rounded-2xl bg-primary-soft px-4 py-3 font-bold text-ink">
          {service.locked
            ? text.attend.locked(service.scope)
            : status === 'ended'
              ? text.attend.closed(formatClock(closesAt))
              : text.attend.upcoming(formatClock(opensAt))}
        </p>
      )}

      <div className="flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div>
          {open && (
            <div role="tablist" className={`mb-4 flex gap-1 rounded-2xl bg-line/70 p-1 ${HAS_SCAN ? '' : 'lg:hidden'}`}>
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`min-h-11 flex-1 rounded-xl font-display font-bold ${item.id === 'list' ? 'lg:hidden' : ''} ${
                    tab === item.id ? 'bg-surface text-primary shadow-sm' : 'text-muted'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {tab === 'scan' && (
            <ScanPanel
              banner={banner}
              present={present}
              onCode={(code) => void record(kidIdFromQr(code), 'Scan QR')}
              onSearch={() => setTab('search')}
            />
          )}
          {tab === 'search' && (
            <SearchPanel
              banner={banner}
              busy={recorder.busy}
              presentIds={presentIds}
              onTap={onTap}
            />
          )}
          {tab === 'list' && (
            <div>
              {banner && <div className="mb-3">{banner}</div>}
              {list(true)}
            </div>
          )}
        </div>
        {open && wide && <aside>{list(false)}</aside>}
      </div>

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
            <Button tone="plain" onClick={() => setCancelling(null)}>
              {text.attend.cancelNo}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function ResultBanner({
  result,
  unsent,
  onUndo,
  onSearch,
  onExpire,
}: {
  result: AttendResult
  unsent: boolean
  onUndo: (kidId: string) => void
  onSearch: () => void
  onExpire: () => void
}) {
  const expire = useRef(onExpire)
  expire.current = onExpire
  useEffect(() => {
    const timer = setTimeout(() => expire.current(), UNDO_MS)
    return () => clearTimeout(timer)
  }, [])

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
      body: unsent ? text.attend.recordedUnsent(formatClock(result.at)) : text.attend.recorded(formatClock(result.at)),
      action: (
        <Button tone="plain" className="px-4 text-base" onClick={() => onUndo(result.kidId)}>
          <RotateCcw size={18} strokeWidth={3} aria-hidden="true" className="hidden sm:block" />
          {text.attend.undo}
        </Button>
      ),
    }
  } else {
    look = { tone: 'bg-warn-soft text-warn', icon: Check, title: result.name, body: text.attend.already(formatClock(result.at)) }
  }
  const Icon = look.icon
  return (
    <div role="status" className={`flex min-h-28 animate-pop items-center gap-3 rounded-3xl p-4 ${look.tone}`}>
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface">
        <Icon size={28} strokeWidth={3.4} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-display text-lg leading-tight font-bold sm:text-xl">{look.title}</p>
        <p className="text-[0.95rem] leading-snug font-semibold">{look.body}</p>
      </div>
      {look.action}
    </div>
  )
}

const NO_KIDS: KidSummary[] = []
const SORTS = [nameSort<KidSummary>()]

function SearchPanel({
  banner,
  busy,
  presentIds,
  onTap,
}: {
  banner: ReactNode
  busy: ReadonlySet<string>
  presentIds: Set<string>
  onTap: (kid: Person, here: boolean) => void
}) {
  const { currentScope, today } = useData()
  const query = useKids(currentScope)
  const fields = useMemo(() => attendFields(today, branch.features.groups), [today])
  const tools = useList(query.data ?? NO_KIDS, { fields, sorts: SORTS, match: matchesSearch, local: true })
  const { shown } = tools
  return (
    <div className="space-y-3">
      <ListBar tools={tools} count={text.kids.count} search={text.attend.searchLabel} quick={branch.features.groups ? 'grup' : undefined} />
      <Loaded query={query}>
        {() => {
          if (shown.length === 0) return <NoMatch tools={tools}>{tools.query.trim() ? text.attend.searchEmpty(tools.query.trim()) : text.kids.empty}</NoMatch>
          return (
            <ul className="card divide-y-2 divide-line overflow-hidden">
              <LongList items={shown}>
                {(kid) => <SearchRow key={kid.id} kid={kid} here={presentIds.has(kid.id)} busy={busy.has(kid.id)} onTap={onTap} />}
              </LongList>
            </ul>
          )
        }}
      </Loaded>
      {banner && <div className="sticky bottom-4 z-10 drop-shadow-xl">{banner}</div>}
    </div>
  )
}

/** Hanya baris yang berubah yang digambar ulang, supaya ketukan berikutnya langsung ditanggapi. */
const SearchRow = memo(function SearchRow({ kid, here, busy, onTap }: { kid: KidSummary; here: boolean; busy: boolean; onTap: (kid: Person, here: boolean) => void }) {
  return (
    <li className="[contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
      <button
        type="button"
        aria-pressed={here}
        aria-busy={busy}
        onClick={() => onTap({ kidId: kid.id, name: kid.name }, here)}
        className={`flex min-h-18 w-full items-center gap-3 px-4 py-2.5 text-left ${here ? 'bg-success-soft' : 'active:bg-primary-soft'}`}
      >
        <Avatar id={kid.id} name={kid.name} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg leading-tight font-extrabold">{kid.name}</span>
          <KidMeta birthDate={kid.birthDate} groupName={kid.groupName} />
        </span>
        <span
          aria-hidden="true"
          className={`inline-flex size-9 items-center justify-center rounded-full border-[3px] ${
            here ? 'animate-pop border-success bg-success text-on-face' : busy ? 'animate-pulse border-success bg-success-soft' : 'border-line'
          }`}
        >
          {here && <Check size={22} strokeWidth={4} />}
        </span>
      </button>
    </li>
  )
})
