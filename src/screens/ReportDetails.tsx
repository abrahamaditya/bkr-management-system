// Rincian di bawah grafik Rekap yang ditulis sebagai daftar: setiap laporan ibadah, dan pergantian pelayan.
import { Link } from 'react-router'
import { LongList } from '../components/LongList'
import type { ServiceReportRow } from '../data/api'
import { rupiah } from '../domain/payments'
import { formatLongDate } from '../domain/time'
import { text } from '../text/id'
import { StatusText } from './ServiceReport'

const copy = text.report.service

/** Setiap laporan ditulis lengkap: angkanya, bedanya dengan aplikasi, dan siapa yang digantikan. */
export function Details({ rows }: { rows: ServiceReportRow[] }) {
  return (
    <section aria-label={copy.details}>
      <h3 className="mt-10 mb-4 text-xl leading-tight">{copy.details}</h3>
      <ul className="grid gap-3">
        <LongList items={rows}>{(row) => {
          const { numbers } = row
          return (
            <li key={row.serviceId}>
              <Link to={`/kegiatan/${row.serviceId}/laporan`} className="card block px-5 py-4.5 leading-snug hover:bg-canvas">
                <span className="flex flex-col sm:flex-row sm:justify-between sm:gap-3">
                  <span>
                    <span className="block row-title">{row.name}</span>
                    <span className="block text-[0.95rem] text-muted">{formatLongDate(row.date)}</span>
                  </span>
                  <StatusText status={row.status}>{text.serviceReport.status[row.status]}</StatusText>
                </span>
                {numbers && (
                  <>
                    <span className="mt-2.5 block">{copy.facts(text.kids.count(numbers.kids), row.present, numbers.companions, numbers.helpers)}{numbers.hall !== null && `, ${copy.hallFact(numbers.hall)}`}.</span>
                    {numbers.offering !== null && <span className="mt-0.5 block font-bold">{copy.offeringFact(rupiah(numbers.offering))}</span>}
                    {numbers.changes.length > 0 && (
                      <span className="mt-2.5 block">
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

/** Siapa yang menggantikan siapa, dari laporan yang sudah ditandatangani. */
export function Changes({ rows }: { rows: ServiceReportRow[] }) {
  return (
    <section aria-label={copy.changes}>
      <h3 className="mt-10 mb-4 text-xl leading-tight">{copy.changes}</h3>
      <ul className="grid gap-3">
        <LongList items={rows}>{(row) => (
          <li key={row.serviceId}>
            <Link to={`/kegiatan/${row.serviceId}/laporan`} className="card block px-5 py-4.5 leading-snug hover:bg-canvas">
              <span className="block row-title">{row.name}</span>
              <span className="mb-2 block text-[0.95rem] text-muted">{formatLongDate(row.date)}</span>
              {row.numbers!.changes.map((change) => <span key={change.task} className="block">{copy.change(change.task, change.planned.join(', '), change.served.join(', '))}</span>)}
            </Link>
          </li>
        )}</LongList>
      </ul>
    </section>
  )
}
