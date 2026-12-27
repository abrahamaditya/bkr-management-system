import { useMutation } from '@tanstack/react-query'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Chart } from '../components/charts'
import { Loaded, ScopePicker } from '../components/data'
import { FilterBar, NoMatch, useFilters, type FilterTools } from '../components/filter'
import { ErrorNote } from '../components/form'
import { LongList } from '../components/LongList'
import { Page } from '../components/Page'
import { Button, Chip, ChipRow, KeepPeriod, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import { AppError, type AttendanceReport, type ReportFilter, type ServiceReportRow } from '../data/api'
import { useData, useKids } from '../data/provider'
import { useAttendanceReport, usePointsReport } from '../data/report'
import { useReportRows } from '../data/service-report'
import { describeValue, joinRange, splitRange, type FilterField } from '../domain/filter'
import { rupiah } from '../domain/payments'
import { monthRange } from '../domain/report'
import { formatLongDate, formatMediumDate } from '../domain/time'
import { saveFile } from '../lib/download'
import { attendanceSections, attendanceStats, kidsPart, kidsTable, monthName, pointsPart, reportsIn, serviceReportsPart, type Part, type ReportFile, type Stat } from '../report/content'
import { text } from '../text/id'
import { statusLook } from './ServiceReport'

const { points: hasPoints, groups, cards, serviceReport: hasReports } = branch.features
/** Periode Arcadia melewati pergantian tahun, jadi bulannya disebut dengan tahun. */
const withYear = hasPoints

/** LP-6: rentang dan kegiatannya kembali kosong setiap kali periode atau tahunnya diganti. */
export function Report() {
  const { scope } = useData()
  return <ReportOf key={scope} scope={scope} />
}

function ReportOf({ scope }: { scope: string }) {
  const { today } = useData()
  const [names, setNames] = useState<string[]>([])
  const fields = useMemo<FilterField<never>[]>(
    () => [
      { key: 'tanggal', label: text.filter.fields.range, kind: 'date', of: () => null },
      { key: 'kegiatan', label: text.filter.fields.service, kind: 'choice', choices: names.map((name) => ({ id: name, label: name, test: () => true })) },
    ],
    [names],
  )
  const tools = useFilters(fields, true)
  const [from, to] = splitRange(tools.values.tanggal!)
  const chosen = tools.values.kegiatan!
  const filter: ReportFilter = { from: from || null, to: to || null, names: chosen }
  const attendance = useAttendanceReport(scope, filter)
  const known = attendance.data?.names
  useEffect(() => {
    if (known) setNames(known)
  }, [known])
  const range = tools.active === 0 ? null : fields.filter((field) => tools.values[field.key]!.length > 0).map((field) => describeValue(field, tools.values[field.key]!)).join('. ')
  const points = usePointsReport(scope)
  const kids = useKids(scope)
  const about = useMemo(() => kids.data && kidsPart(kids.data, today, { groups, cards }), [kids.data, today])
  const earned = hasPoints && points.data ? pointsPart(points.data, scope) : undefined

  const { role } = useSession()
  const reports = useReportRows(scope)
  const wanted = JSON.stringify(filter)
  const rows = useMemo(() => reports.data && reportsIn(reports.data, JSON.parse(wanted) as ReportFilter), [reports.data, wanted])
  const services = useMemo(() => rows && serviceReportsPart(rows, role === 'superadmin'), [rows, role])

  const report = attendance.isPlaceholderData ? undefined : attendance.data
  const file: ReportFile | null =
    report && about && (earned || !hasPoints) && (services || !hasReports)
      ? {
          title: text.report.file.title(branch.name),
          range: range ? `${text.report.file.scope(scope)}, ${range}` : text.report.file.scope(scope),
          through: report.through && formatMediumDate(report.through),
          made: formatMediumDate(today),
          stats: attendanceStats(report),
          parts: [
            ...(report.services > 0 ? [{ title: text.report.attendanceTitle, sections: attendanceSections(report) }] : []),
            ...(services && rows!.length > 0 ? [services] : []),
            ...(earned ? [earned] : []),
            about,
          ],
        }
      : null

  return (
    <Page title={text.report.title} actions={<><ScopePicker /><Downloads file={file} scope={scope} filter={filter} /></>}>
      <Loaded query={attendance}>{(data) => <Attendance data={data} scope={scope} tools={tools} stale={attendance.isPlaceholderData} />}</Loaded>
      {hasReports && <Loaded query={reports}>{() => services && <PartView part={services} />}</Loaded>}
      {rows && rows.length > 0 && <Details rows={rows} />}
      {hasPoints && <Loaded query={points}>{(data) => <PartView part={pointsPart(data, scope)} />}</Loaded>}
      <Loaded query={kids}>{() => about && <PartView part={about} />}</Loaded>
    </Page>
  )
}

function Attendance({ data, scope, tools, stale }: { data: AttendanceReport; scope: string; tools: FilterTools<never>; stale: boolean }) {
  const chosen = tools.values.tanggal!
  if (data.months.length === 0)
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <KidTrio className="w-52" />
        <h2 className="mt-4 text-2xl"><KeepPeriod>{text.report.empty(text.scope.name(scope))}</KeepPeriod></h2>
      </div>
    )
  return (
    <section aria-label={text.report.attendanceTitle} aria-busy={stale} className={`transition-opacity ${stale ? 'opacity-50' : ''}`}>
      <h2 className="mt-3 text-xl leading-tight lg:text-2xl">{text.report.attendanceTitle}</h2>
      {data.through && <p className="text-muted">{text.report.through(formatMediumDate(data.through))}</p>}
      <div className="mt-3 grid gap-3">
        {data.months.length > 1 && (
          <ChipRow label={text.report.month}>
            <Chip active={chosen.length === 0} onClick={() => tools.set('tanggal', [])}>{text.report.allMonths}</Chip>
            {data.months.map((month) => {
              const value = joinRange(monthRange(month).from, monthRange(month).to)
              return <Chip key={month} active={chosen[0] === value[0]} onClick={() => tools.set('tanggal', value)}>{monthName(month, withYear)}</Chip>
            })}
          </ChipRow>
        )}
        <FilterBar tools={tools} done={data.services === 0 ? null : text.report.show} />
      </div>
      {data.services === 0 ? (
        <NoMatch tools={tools}>{text.services.noMatch}</NoMatch>
      ) : (
        <>
          <Stats stats={attendanceStats(data)} />
          <Cards>
            {attendanceSections(data).map((section) => (
              <Card key={section.title} title={section.title} wide={section.kind === 'weeks'}>
                <Chart section={section} />
              </Card>
            ))}
          </Cards>
        </>
      )}
    </section>
  )
}

const PartView = ({ part }: { part: Part }) => (
  <section aria-label={part.title}>
    <h2 className="mt-10 text-xl leading-tight lg:text-2xl"><KeepPeriod>{part.title}</KeepPeriod></h2>
    <p className="mt-1 text-muted">{part.note}</p>
    {part.stats && part.stats.length > 0 && <Stats stats={part.stats} />}
    <Cards>
      {part.sections.filter((section) => section.kind !== 'table').map((section) => (
        <Card key={section.title} title={section.title}>
          <Chart section={section} />
        </Card>
      ))}
    </Cards>
  </section>
)

const Stats = ({ stats }: { stats: Stat[] }) => (
  <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {stats.map((item) => (
      <div key={item.label} className="card flex flex-col-reverse justify-end px-4 py-3 nth-5:col-span-2 lg:nth-5:col-span-4">
        <dt className="leading-tight font-semibold text-muted">{item.label}</dt>
        <dd className="font-display text-4xl leading-tight font-bold">{item.shown}</dd>
      </div>
    ))}
  </dl>
)

/** Setiap laporan ditulis lengkap: angkanya, bedanya dengan aplikasi, dan siapa yang digantikan. */
function Details({ rows }: { rows: ServiceReportRow[] }) {
  const copy = text.report.service
  return (
    <section aria-label={copy.details} className="mt-4">
      <h3 className="mb-2 text-lg leading-tight">{copy.details}</h3>
      <ul className="card divide-y-2 divide-line overflow-hidden">
        <LongList items={rows}>{(row) => {
          const { icon: Icon, className } = statusLook(row.status)
          const { numbers } = row
          return (
            <li key={row.serviceId}>
              <Link to={`/kegiatan/${row.serviceId}/laporan`} className="block px-4 py-3 leading-snug hover:bg-canvas">
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-lg font-extrabold">{row.name}</span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-bold ${className}`}><Icon size={16} strokeWidth={2.8} aria-hidden="true" />{text.serviceReport.status[row.status]}</span>
                </span>
                <span className="block font-bold text-muted">{formatLongDate(row.date)}</span>
                {numbers && (
                  <>
                    <span className="mt-1 block">{copy.facts(text.kids.count(numbers.kids), row.present, numbers.companions, numbers.helpers)}{numbers.hall !== null && `, ${copy.hallFact(numbers.hall)}`}.</span>
                    {numbers.offering !== null && <span className="block font-bold">{copy.offeringFact(rupiah(numbers.offering))}</span>}
                    {numbers.changes.length > 0 && (
                      <span className="mt-1.5 block">
                        <span className="block font-bold">{copy.changes}</span>
                        {numbers.changes.map((change) => <span key={change.task} className="block text-muted">{copy.change(change.task, change.planned.join(', '), change.served.join(', '))}</span>)}
                      </span>
                    )}
                  </>
                )}
              </Link>
            </li>
          )
        }}</LongList>
      </ul>
    </section>
  )
}

const Cards = ({ children }: { children: ReactNode }) => <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">{children}</div>
const Card = ({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) => (
  <section aria-label={title} className={`card min-w-0 p-5 ${wide ? 'lg:col-span-2' : ''}`}>
    <h3 className="mb-4 text-lg leading-tight">{title}</h3>
    {children}
  </section>
)

function Downloads({ file, scope, filter }: { file: ReportFile | null; scope: string; filter: ReportFilter }) {
  const { api, today } = useData()
  const kids = useKids(scope)
  const [open, setOpen] = useState(false)
  const make = useMutation<void, AppError, 'pdf' | 'xlsx'>({
    mutationFn: async (kind) => {
      if (!file || !kids.data) return
      try {
        const dates = filter.from || filter.to ? [filter.from ?? '', filter.to ?? ''].filter(Boolean).join(' sampai ') : scope
        const name = `${file.title} ${dates}${filter.names.length > 0 ? `, ${filter.names.length} kegiatan` : ''}.${kind}`
        if (kind === 'pdf') {
          const { createPdf } = await import('../report/pdf')
          const color = getComputedStyle(document.documentElement).getPropertyValue('--print').trim()
          saveFile(createPdf(file, color || '#0b5fdb'), name)
        } else {
          const [{ createExcel }, days] = await Promise.all([import('../report/excel'), api.kidDays(scope, filter)])
          saveFile(await createExcel(file, kidsTable(kids.data, days, today, groups)), name)
        }
      } catch (error) {
        throw error instanceof AppError ? error : new AppError('unknown')
      }
    },
  })
  const busy = make.isPending ? make.variables : null
  return (
    <>
      <button
        type="button"
        aria-label={text.report.download}
        disabled={!file}
        onClick={() => {
          make.reset()
          setOpen(true)
        }}
        className="key size-12 shrink-0 p-0 sm:w-auto sm:px-5"
        style={keyStyle('primary')}
      >
        <Download size={22} strokeWidth={3} aria-hidden="true" />
        <span className="hidden sm:inline">{text.report.downloadShort}</span>
      </button>
      {open && file && (
        <Sheet title={text.report.download} onClose={() => setOpen(false)}>
          <p className="mt-1 text-lg text-muted">{file.range}</p>
          <div className="mt-5 grid gap-3">
            <Button tone="plain" disabled={make.isPending} onClick={() => make.mutate('pdf')}>
              <FileText size={22} aria-hidden="true" />
              {busy === 'pdf' ? text.report.making : text.report.pdf}
            </Button>
            <Button tone="plain" disabled={make.isPending} onClick={() => make.mutate('xlsx')}>
              <FileSpreadsheet size={22} aria-hidden="true" />
              {busy === 'xlsx' ? text.report.making : text.report.excel}
            </Button>
          </div>
          <p className="mt-3 text-muted">{text.report.excelNote}</p>
          <ErrorNote error={make.error} className="mt-3" />
        </Sheet>
      )}
    </>
  )
}
