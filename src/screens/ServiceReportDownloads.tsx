import { useMutation } from '@tanstack/react-query'
import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { useSession } from '../auth/session'
import { ErrorNote } from '../components/form'
import { Button, Sheet } from '../components/ui'
import { AppError, type ServiceReportDetail } from '../data/api'
import { useData } from '../data/provider'
import { formatLongDate } from '../domain/time'
import { saveFile } from '../lib/download'
import { text } from '../text/id'

const copy = text.serviceReport

/** Logonya berformat webp, sedangkan PDF hanya mengenal PNG. Tanpa logo, lembarnya tetap jadi. */
async function readLogo() {
  try {
    const image = new Image()
    image.src = '/logo-bkr.webp'
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext('2d')!.drawImage(image, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** LI-13. Lembar Persembahan Kasih berisi jumlah semua ibadah, jadi hanya untuk superadmin, termasuk koordinator dan wakilnya. */
export function ReportDownloads({ report }: { report: ServiceReportDetail }) {
  const { api } = useData()
  const { role } = useSession()
  const [open, setOpen] = useState(false)
  const { service, content } = report
  const make = useMutation<void, AppError, 'service' | 'offering'>({
    mutationFn: async (kind) => {
      try {
        const pdf = await import('../report/service-pdf')
        if (kind === 'service') saveFile(pdf.serviceReportPdf(report, content!, await readLogo()), `${copy.sheet.service} ${service.name} ${service.date}.pdf`)
        else saveFile(pdf.offeringPdf(service.date, await api.dayServiceReports(service.date)), `${copy.sheet.offering} ${service.date}.pdf`)
      } catch (error) {
        throw error instanceof AppError ? error : new AppError('unknown')
      }
    },
  })
  const busy = make.isPending ? make.variables : null
  return (
    <>
      <Button
        tone="plain"
        className="text-base"
        onClick={() => {
          make.reset()
          setOpen(true)
        }}
      >
        <Download size={20} strokeWidth={3} aria-hidden="true" />
        {copy.sheet.download}
      </Button>
      {open && (
        <Sheet title={copy.download} onClose={() => setOpen(false)}>
          <div className="mt-4 grid gap-4">
            <div>
              <Button tone="plain" className="w-full" disabled={make.isPending} onClick={() => make.mutate('service')}>
                <FileText size={22} aria-hidden="true" />
                {busy === 'service' ? copy.making : copy.sheet.service}
              </Button>
              <p className="mt-1.5 leading-snug text-muted">{copy.sheet.aboutService(service.name)}</p>
            </div>
            {role === 'superadmin' && (
              <div>
                <Button tone="plain" className="w-full" disabled={make.isPending} onClick={() => make.mutate('offering')}>
                  <FileText size={22} aria-hidden="true" />
                  {busy === 'offering' ? copy.making : copy.sheet.offeringShort}
                </Button>
                <p className="mt-1.5 leading-snug text-muted">{copy.sheet.aboutOffering(formatLongDate(service.date))}</p>
              </div>
            )}
          </div>
          <ErrorNote error={make.error} className="mt-3" />
        </Sheet>
      )}
    </>
  )
}
