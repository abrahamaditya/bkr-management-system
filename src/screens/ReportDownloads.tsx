import { useMutation } from '@tanstack/react-query'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { ErrorNote } from '../components/form'
import { Button, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import { AppError, type ReportFilter } from '../data/api'
import { useData, useKids } from '../data/provider'
import { saveFile } from '../lib/download'
import { kidsTable, type Part, type ReportFile } from '../report/content'
import { text } from '../text/id'

const { groups } = branch.features

/** Isinya disusun saat diunduh, karena rekap lengkap juga memuat bagian yang belum dibuka. */
export type Draft = Omit<ReportFile, 'parts'> & { parts: () => Promise<Part[]>; about: string }

export function Downloads({ draft, scope, filter }: { draft: Draft | null; scope: string; filter: ReportFilter }) {
  const { api, today } = useData()
  const kids = useKids(scope)
  const [open, setOpen] = useState(false)
  const make = useMutation<void, AppError, 'pdf' | 'xlsx'>({
    mutationFn: async (kind) => {
      if (!draft || !kids.data) return
      try {
        const file = { ...draft, parts: await draft.parts() }
        const dates = filter.from || filter.to ? `, ${[filter.from ?? '', filter.to ?? ''].filter(Boolean).join(' sampai ')}` : ''
        const name = `${file.title} ${file.name}${dates}.${kind}`
        if (kind === 'pdf') {
          const { createPdf } = await import('../report/pdf')
          const color = getComputedStyle(document.documentElement).getPropertyValue('--print').trim()
          saveFile(createPdf(file, color || '#0b5fdb'), name)
        } else {
          const [{ createExcel }, days] = await Promise.all([import('../report/excel'), api.kidDays(scope, filter)])
          saveFile(await createExcel(file, kidsTable(kids.data, days, file, today, groups)), name)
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
        disabled={!draft}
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
      {open && draft && (
        <Sheet title={text.report.download} cross onClose={() => setOpen(false)}>
          <p className="mt-1 text-lg text-muted">{draft.about}</p>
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
