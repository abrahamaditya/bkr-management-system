import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, ScopePicker } from '../components/data'
import { FilterBar, useFilters, type FilterTools } from '../components/filter'
import { Page } from '../components/Page'
import { Select } from '../components/picker'
import { serviceLook } from '../components/serviceLook'
import { ServiceTile } from '../components/ServiceTile'
import { Tabs } from '../components/ui'
import { branch } from '../config/current'
import type { ReportFilter } from '../data/api'
import { useData, useKids } from '../data/provider'
import { useAttendanceReport, useFollowUp, usePointsReport, useRecapSources } from '../data/report'
import { useReportRows } from '../data/service-report'
import { describeValue, joinRange, splitRange, type FilterField } from '../domain/filter'
import { monthRange } from '../domain/report'
import { formatMediumDate } from '../domain/time'
import { attendancePart, specialPart, splitServices, type AttendanceView, type Has } from '../report/attendance'
import { cardsPart } from '../report/card-recap'
import { attentionSection, FOLLOW_UPS, kidsPart, monthName, pointsPart, reportsIn, serviceReportsPart, type FollowUpId, type Part } from '../report/content'
import { helpersPart } from '../report/helpers'
import { text } from '../text/id'
import { Details } from './ReportDetails'
import { Downloads, type Draft } from './ReportDownloads'
import { Nothing, Subjects, type Subject } from './ReportParts'
import { FollowUpSheet } from './ReportPeople'
import { Attendance, CardRecap, Helpers, PartView } from './ReportSubjects'

const { points: hasPoints, groups, cards, scan, serviceReport: hasReports, serviceSchedule, followUp: hasFollowUp } = branch.features
const HAS: Has = { branch: branch.id, scan, helpers: serviceSchedule, groups, cards }
/** Periode Arcadia melewati pergantian tahun, jadi bulannya disebut dengan tahun. */
const withYear = hasPoints
const EVERYTHING: ReportFilter = { from: null, to: null, names: [] }
const NO_NAMES: string[] = []
const LIST_PARAM: Record<FollowUpId, string> = { never: 'belum-hadir', rare: 'di-bawah-50', cards: 'kartu' }

type PartId = AttendanceView | 'laporan' | 'pembina' | 'kartu' | 'poin'
interface SubjectParts extends Subject {
  /** Lebih dari satu: pilihannya tampil di bawah kartunya. */
  parts: { id: PartId; title: string }[]
}
const when = <T,>(shown: boolean, ...items: T[]) => (shown ? items : [])
const { subjects, views } = text.report
/** Setiap kartu menjawab satu hal: anaknya, ibadahnya, kakaknya, atau kartunya. */
const SUBJECTS: SubjectParts[] = [
  { title: subjects.anak, felt: 'kids', look: { tint: 'blue', puppet: 'curls' }, parts: [{ id: 'anak', title: subjects.anak }] },
  {
    title: subjects.ibadah,
    felt: 'book',
    look: { tint: 'amber', puppet: 'glasses' },
    parts: [{ id: 'semua', title: views.semua }, { id: 'ibadah', title: views.ibadah }, { id: 'khusus', title: views.khusus }, ...when<{ id: PartId; title: string }>(hasReports, { id: 'laporan', title: text.serviceReport.title })],
  },
  ...when<SubjectParts>(serviceSchedule, { title: subjects.pembina, felt: 'helper', look: { tint: 'pink', puppet: 'long' }, parts: [{ id: 'pembina', title: subjects.pembina }] }),
  ...when<SubjectParts>(cards, { title: subjects.kartu, felt: 'idcard', look: { tint: 'green', puppet: 'cap' }, parts: [{ id: 'kartu', title: subjects.kartu }] }),
  ...when<SubjectParts>(hasPoints, { title: subjects.poin, felt: 'trophy', look: { tint: 'green', puppet: 'headband' }, parts: [{ id: 'poin', title: subjects.poin }] }),
]
/** LP-6: yang mengikuti rentang tanggal dan nama kegiatan. Kartu adalah keadaan hari ini. */
const RANGED: PartId[] = ['anak', 'semua', 'ibadah', 'khusus', 'laporan', 'pembina']

/** LP-6: rentang dan kegiatannya kembali kosong setiap kali periode atau tahunnya diganti. */
export function Report() {
  const { scope } = useData()
  const [, setParams] = useSearchParams()
  const last = useRef(scope)
  useEffect(() => {
    if (last.current === scope) return
    last.current = scope
    setParams((params) => without(params, 'tanggal', 'kegiatan', 'kali', 'kakak', 'daftar'), { replace: true })
  }, [scope, setParams])
  return <ReportOf key={scope} scope={scope} />
}

function without(params: URLSearchParams, ...keys: string[]) {
  const next = new URLSearchParams(params)
  for (const key of keys) next.delete(key)
  return next
}

function ReportOf({ scope }: { scope: string }) {
  const { today } = useData()
  const { role } = useSession()
  const isAdmin = role === 'superadmin'
  const subjects = useMemo(
    () =>
      isAdmin
        ? SUBJECTS
        : SUBJECTS.map((item) => ({ ...item, parts: item.parts.filter((part) => part.id !== 'laporan') })),
    [isAdmin],
  )
  const partsAllowed = useMemo(() => subjects.flatMap((item) => item.parts.map(({ id }) => id)), [subjects])
  const [params, setParams] = useSearchParams()
  const shown = partsAllowed.find((id) => id === params.get('bagian')) ?? 'anak'
  const subject = subjects.find((item) => item.parts.some(({ id }) => id === shown))!
  /** Kehadiran yang sedang dihitung. Di bagian lain angkanya tetap dari semua ibadah, untuk unduhan lengkap. */
  const view = shown === 'ibadah' || shown === 'khusus' ? shown : 'semua'
  const go = (changes: Record<string, string | null>) =>
    setParams((old) => {
      const next = without(old, 'kali', 'kakak', 'daftar')
      for (const [key, value] of Object.entries(changes)) value === null ? next.delete(key) : next.set(key, value)
      return next
    }, { replace: true })
  const show = (id: PartId) => go({ bagian: id === 'anak' ? null : id })

  // Tanpa filter: menentukan bulan dan nama kegiatan yang bisa dipilih.
  const base = useAttendanceReport(scope, 'semua', EVERYTHING)
  const names = base.data?.names ?? NO_NAMES
  const { regular, special } = useMemo(() => splitServices(names, branch.id), [names])
  const service = regular.find((name) => name === params.get('ibadah')) ?? regular[0]
  const fields = useMemo<FilterField<never>[]>(() => {
    const choices = view === 'khusus' ? special : names
    return [
      { key: 'tanggal', label: text.filter.fields.range, kind: 'date', of: () => null },
      // Per Ibadah memilih ibadahnya lewat gambar di atasnya.
      ...(view === 'ibadah' ? [] : [{ key: 'kegiatan', label: text.report.columns.service, kind: 'choice', choices: choices.map((name) => ({ id: name, label: name, test: () => true })) } satisfies FilterField<never>]),
    ]
  }, [names, special, view])
  const tools = useFilters(fields)
  const [from, to] = splitRange(tools.values.tanggal!)
  const chosen = tools.values.kegiatan ?? NO_NAMES
  const wantedNames = view === 'ibadah' ? (service ? [service] : []) : view === 'khusus' && chosen.length === 0 ? special : chosen
  const filter: ReportFilter = { from: from || null, to: to || null, names: wantedNames }
  // LP-11 hanya menghitung ibadah yang disebut namanya.
  const served: ReportFilter = { ...filter, names: chosen.length > 0 ? chosen : names }
  // Tanpa nama, isinya akan menjadi semua ibadah.
  const askable = view === 'semua' || wantedNames.length > 0
  const attendance = useAttendanceReport(scope, view === 'ibadah' ? `ibadah ${service}` : view, filter, askable)

  const points = usePointsReport(scope)
  const kids = useKids(scope)
  const followUp = useFollowUp(scope)
  const list = FOLLOW_UPS.find((id) => LIST_PARAM[id] === params.get('daftar'))
  const reports = useReportRows(scope, isAdmin)
  const wanted = JSON.stringify(filter)
  const rows = useMemo(() => (isAdmin && reports.data ? reportsIn(reports.data, JSON.parse(wanted) as ReportFilter) : undefined), [isAdmin, reports.data, wanted])
  const services = useMemo(() => (isAdmin && rows ? serviceReportsPart(rows, true) : undefined), [isAdmin, rows])
  const narrowed = tools.active > 0
  const partOf = useMemo(() => {
    const [report, all] = [attendance.data, kids.data]
    if (!askable || !report || report.services === 0 || !all) return () => undefined
    const attention = followUp.data ? attentionSection(followUp.data, narrowed ? text.report.wholeScope(text.scope.name(scope)) : undefined) : []
    return (id: AttendanceView) => attendancePart(report, all, today, id, HAS, { chosen: chosen.length > 0, attention, narrowed, base: base.data })
  }, [askable, base.data, attendance.data, kids.data, followUp.data, narrowed, scope, today, chosen.length])
  const present = useMemo(() => (shown === 'anak' || shown === 'semua' || shown === 'ibadah' || shown === 'khusus' ? partOf(shown) : undefined), [partOf, shown])

  const range = [
    text.report.file.scope(scope),
    ...(view === 'ibadah' && service ? [service] : view === 'khusus' ? [views.khusus] : []),
    ...fields.filter((field) => tools.values[field.key]!.length > 0).map((field) => describeValue(field, tools.values[field.key]!)),
  ].join(', ')
  const report = askable && !attendance.isPlaceholderData ? attendance.data : undefined
  // LP-6: Per Ibadah dan Ibadah Khusus hanya mengunduh bagiannya. Halaman lain mengunduh rekap lengkap.
  const whole = view === 'semua'
  const sources = useRecapSources()
  const parts = async (): Promise<Part[]> => {
    const own = services && rows!.length > 0 ? [services] : []
    const found = (...items: (Part | null | undefined)[]) => items.filter((item) => item != null)
    if (!whole) return [...found(partOf(view)), ...own]
    // Hanya MDL yang punya jadwal pelayanan dan kartu.
    const more = serviceSchedule && cards ? await sources(scope, served) : null
    return found(
      partOf('anak') ?? kidsPart(kids.data!, today, HAS),
      partOf('semua'),
      ...(chosen.length === 0 ? [specialPart(report!, branch.id)] : []),
      ...own,
      more && helpersPart(more.report, more.helpers),
      more && cardsPart(kids.data!, more.cards, more.payments, today),
      points.data && pointsPart(points.data, scope),
    )
  }
  const draft: Draft | null =
    report && kids.data && (!whole || ((followUp.data || !hasFollowUp) && (points.data || !hasPoints))) && (services || !hasReports)
      ? {
          title: text.report.file.title(branch.name),
          range,
          about: whole ? text.report.whole(range) : range,
          name: [scope, ...(view === 'ibadah' ? [service!] : view === 'khusus' ? [views.khusus] : [])].join(', '),
          through: report.through && formatMediumDate(report.through),
          made: formatMediumDate(today),
          times: report.times,
          former: report.former,
          parts,
        }
      : null

  const months = base.data?.months ?? []
  const { look } = subject
  const open = (name: string) => go(regular.includes(name) ? { bagian: 'ibadah', ibadah: name } : { bagian: 'khusus', kegiatan: special.includes(name) ? name : null })
  const openList = (id: FollowUpId) => go({ daftar: LIST_PARAM[id] })
  return (
    <Page title={text.report.title} actions={<><ScopePicker /><Downloads draft={draft} scope={scope} filter={filter} /></>}>
      <Subjects items={subjects} chosen={subject} onChoose={(item) => item !== subject && show(item.parts[0]!.id)} />
      {subject.parts.length > 1 && (
        <div className="mb-5">
          <Tabs label={text.report.services} items={subject.parts.map(({ id, title }) => ({ title, active: shown === id, onClick: () => show(id) }))} />
        </div>
      )}
      {view === 'ibadah' && regular.length > 0 && (
        <div role="group" aria-label={text.report.pickService} className={`mb-5 grid gap-2 ${regular.length > 4 ? 'grid-cols-2 min-[360px]:grid-cols-3 sm:grid-cols-4 xl:grid-cols-8' : 'auto-cols-fr grid-flow-col sm:max-w-xl'}`}>
          {regular.map((name) => <ServiceTile key={name} small name={name} active={name === service} onClick={() => go({ ibadah: name })} />)}
        </div>
      )}
      {RANGED.includes(shown) && askable && months.length > 0 && <Range tools={tools} months={months} empty={attendance.data?.services === 0} />}
      {RANGED.includes(shown) && shown !== 'laporan' && (
        <Loaded query={base}>
          {() => months.length === 0 && shown === 'anak' ? (
            <Loaded query={kids}>{(all) => <PartView id="anak" part={kidsPart(all, today, HAS, text.report.empty(text.scope.name(scope)))} look={look} />}</Loaded>
          ) : months.length === 0 || !askable ? (
            <Nothing title={(months.length === 0 ? text.report.empty : view === 'khusus' ? text.report.noSpecial : text.report.noRegular)(text.scope.name(scope))} />
          ) : shown === 'pembina' ? (
            <Helpers scope={scope} filter={served} look={look} about={range} reports={rows ?? []} />
          ) : (
            <Loaded query={attendance}>{(data) => (
              <Loaded query={kids}>{(all) => (
                <Loaded<unknown> query={shown === 'anak' && hasFollowUp ? followUp : kids}>{() => (
                  <Attendance
                    data={data}
                    kids={all}
                    part={present}
                    view={shown as AttendanceView}
                    look={shown === 'ibadah' ? serviceLook(service!) : look}
                    about={range}
                    tools={tools}
                    stale={attendance.isPlaceholderData}
                    onOpen={open}
                    onList={openList}
                  />
                )}</Loaded>
              )}</Loaded>
            )}</Loaded>
          )}
        </Loaded>
      )}
      {shown === 'laporan' && (
        <Loaded query={reports}>
          {() => services && rows && (
            <PartView
              id="laporan"
              part={services}
              look={look}
              details={rows.length > 0 ? { id: 'rincian', title: text.report.service.details, body: <Details rows={rows} /> } : undefined}
              onPick={(name) => tools.set('kegiatan', [name])}
            />
          )}
        </Loaded>
      )}
      {shown === 'poin' && <Loaded query={points}>{(data) => <PartView id="poin" part={pointsPart(data, scope)} look={look} />}</Loaded>}
      {shown === 'kartu' && <Loaded query={kids}>{(all) => <CardRecap kids={all} look={look} onList={openList} />}</Loaded>}
      {list && followUp.data && <FollowUpSheet key={list} id={list} data={followUp.data} scope={scope} onClose={() => go({ daftar: null })} />}
    </Page>
  )
}

/** Bulannya langsung bisa dipilih. Rentang lain dan nama kegiatan ada di Filter. */
function Range({ tools, months, empty }: { tools: FilterTools<never>; months: string[]; empty: boolean }) {
  const ranges = months.map((month) => ({ value: monthRange(month).from, label: monthName(month, withYear), range: joinRange(monthRange(month).from, monthRange(month).to) }))
  const chosen = tools.values.tanggal!
  return (
    <FilterBar
      tools={tools}
      done={empty ? null : text.report.show}
      lead={
        months.length > 1 && (
          <Select
            label={text.report.month}
            placeholder={chosen.length > 0 ? text.report.otherRange : undefined}
            options={[{ value: '', label: text.report.allMonths }, ...ranges]}
            value={chosen.length === 0 ? '' : (ranges.find((item) => item.range[0] === chosen[0])?.value ?? '-')}
            onChange={(value) => tools.set('tanggal', ranges.find((item) => item.value === value)?.range ?? [])}
          />
        )
      }
    />
  )
}
