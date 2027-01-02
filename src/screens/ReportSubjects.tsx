// Isi Rekap untuk setiap hal yang dilihat: absensi dan ibadah, kakak pembina, dan kartu anak.
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { Loaded } from '../components/data'
import { NoMatch, type FilterTools } from '../components/filter'
import type { AttendanceReport, KidSummary, ReportFilter, ServiceReportRow } from '../data/api'
import { useCardPayments, useCards } from '../data/cards'
import { useData } from '../data/provider'
import { useAttendanceReport } from '../data/report'
import { useHelpers } from '../data/roster'
import { splitRange } from '../domain/filter'
import { countedNote, kidTimes, mergedNote, type AttendanceView } from '../report/attendance'
import { cardsPart } from '../report/card-recap'
import type { Part } from '../report/content'
import { helperTimes, helpersPart } from '../report/helpers'
import { text } from '../text/id'
import { Changes } from './ReportDetails'
import { Board, Nothing, type Look } from './ReportParts'
import { HelperTimesSheet, KidTimesSheet } from './ReportPeople'

type Actions = Pick<Parameters<typeof Board>[0], 'details' | 'onPick' | 'onList' | 'onOpen' | 'onRange' | 'onAll'>

/** Disimpan di alamat halaman, jadi setelah membuka satu nama lalu kembali, daftarnya masih terbuka. */
function useRange(key: string) {
  const [params, setParams] = useSearchParams()
  const put = (value: string | null) =>
    setParams((old) => {
      const next = new URLSearchParams(old)
      value === null ? next.delete(key) : next.set(key, value)
      return next
    }, { replace: true })
  const saved = params.get(key)
  return {
    range: saved === null ? null : splitRange([saved]),
    open: (from: number | string, to: number | string) => put(`${from}..${to}`),
    close: () => put(null),
  }
}

export const PartView = ({ id, part, look, stale = false, ...actions }: { id: string; part: Part; look: Look; stale?: boolean } & Actions) => (
  <section aria-label={part.title} aria-busy={stale} className={`transition-opacity ${stale ? 'opacity-50' : ''}`}>
    <h2 className="sr-only">{part.title}</h2>
    <Board id={id} stats={part.stats ?? (part.lead ? [part.lead.stat] : [])} look={look} note={part.lead?.note ?? part.note} sections={part.sections} {...actions} />
  </section>
)

export function Attendance({ data, kids, part, view, look, about, tools, stale, onOpen, onList }: {
  data: AttendanceReport
  kids: KidSummary[]
  part: Part | undefined
  view: AttendanceView
  look: Look
  about: string
  tools: FilterTools<never>
  stale: boolean
} & Pick<Actions, 'onList' | 'onOpen'>) {
  const [kidRange, helperRange] = [useRange('kali'), useRange('kakak')]
  const listed = kidRange.range !== null
  const times = useMemo(() => (listed ? kidTimes(data, kids) : null), [listed, data, kids])
  if (!part) return <NoMatch tools={tools}>{countedNote(data) || mergedNote(data) || text.services.noMatch}</NoMatch>
  return (
    <>
      <PartView
        id={view}
        part={part}
        look={look}
        stale={stale}
        onOpen={view === 'semua' ? onOpen : undefined}
        onPick={view === 'khusus' ? (name) => tools.set('kegiatan', [name]) : undefined}
        onRange={([from, to]) => kidRange.open(from, to)}
        onAll={(section) => (section.kids ? kidRange : helperRange).open(1, '')}
        onList={onList}
      />
      {times && kidRange.range && <KidTimesSheet kids={times} about={about} range={kidRange.range} onRange={kidRange.open} onClose={kidRange.close} />}
      {helperRange.range && data.helpers.length > 0 && <HelperTimesSheet helpers={data.helpers} about={about} range={helperRange.range} onRange={helperRange.open} onClose={helperRange.close} />}
    </>
  )
}

/** LP-11 dan LP-14. filter: semua ibadah yang dihitung harus disebut namanya. */
export function Helpers({ scope, filter, look, about, reports }: { scope: string; filter: ReportFilter; look: Look; about: string; reports: ServiceReportRow[] }) {
  const query = useAttendanceReport(scope, 'pembina', filter)
  const helpers = useHelpers()
  const { range, open, close } = useRange('kakak')
  const changed = reports.filter((row) => row.numbers && row.numbers.changes.length > 0)
  return (
    <Loaded query={query}>{(data) => (
      <Loaded query={helpers}>{(all) => {
        const part = helpersPart(data, all)
        if (!part) return <Nothing title={text.report.noServed}>{text.report.noHelpers}</Nothing>
        return (
          <>
            <PartView
              id="pembina"
              part={part}
              look={look}
              stale={query.isPlaceholderData}
              details={changed.length > 0 ? { id: 'pergantian', title: text.report.service.changes, body: <Changes rows={changed} /> } : undefined}
              onRange={([from, to]) => open(from, to)}
              onAll={() => open(1, '')}
            />
            {range && <HelperTimesSheet helpers={helperTimes(data.helpers, all)} about={about} range={range} onRange={open} onClose={close} />}
          </>
        )
      }}</Loaded>
    )}</Loaded>
  )
}

export function CardRecap({ kids, look, onList }: { kids: KidSummary[]; look: Look } & Pick<Actions, 'onList'>) {
  const { today } = useData()
  const [cards, payments] = [useCards(), useCardPayments()]
  return (
    <Loaded query={cards}>{(overview) => (
      <Loaded query={payments}>{(paid) => <PartView id="kartu" part={cardsPart(kids, overview, paid, today)} look={look} onList={onList} />}</Loaded>
    )}</Loaded>
  )
}
