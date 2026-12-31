// Bagian laporan ibadah yang dipakai waktu mengisi maupun waktu membaca.
import { Repeat2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useSession } from '../auth/session'
import { useToast } from '../components/data'
import { ErrorNote } from '../components/form'
import { SignatureImage, SignaturePad } from '../components/Signature'
import { Button, Dismiss, Sheet } from '../components/ui'
import type { ReportContent, ReportTask, ServiceReportDetail } from '../data/api'
import { useAction } from '../data/provider'
import { isReplaced, namesOf, servants, totalKids } from '../domain/service-report'
import { formatClock, formatMediumDate, jakartaDate } from '../domain/time'
import { staffName, text } from '../text/id'

const copy = text.serviceReport

export const whoText = (nickname: string | null) => staffName(nickname, null)
export const whenText = (at: string) => copy.at(formatMediumDate(jakartaDate(new Date(at))), formatClock(new Date(at)))
/** LI-5 */
export const compareText = (total: number, present: number) =>
  total === present ? copy.same : (total > present ? copy.more : copy.fewer)(text.kids.count(present), Math.abs(total - present))

export const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section aria-label={title} className="card min-w-0 p-5 sm:p-6">
    <h2 className="text-lg leading-tight">{title}</h2>
    {note && <p className="mt-1.5 text-[0.95rem] leading-snug text-muted">{note}</p>}
    <div className="mt-4">{children}</div>
  </section>
)

/** LI-2: nama di jadwal, kalau yang melayani berbeda. */
export const Planned = ({ task }: { task: ReportTask }) =>
  isReplaced(task) && (
    <span className="mt-0.5 flex items-start gap-1.5 text-sm leading-snug font-bold text-warn">
      <Repeat2 size={16} strokeWidth={2.8} aria-hidden="true" className="mt-0.5 shrink-0" />
      {copy.planned(namesOf(task.planned))}
    </span>
  )

/** LI-10. `before` menyimpan isian terakhir lebih dulu, dan hasilnya versi laporan yang ditandatangani. */
export function SignSheet({ report, content, before, onClose }: { report: ServiceReportDetail; content: ReportContent; before: () => Promise<number>; onClose: () => void }) {
  const { name } = useSession()
  const toast = useToast()
  const [drawing, setDrawing] = useState(report.signature === null)
  const [strokes, setStrokes] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const sign = useAction(async (api, drawn: string | null) => api.signServiceReport(report.service.id, await before(), drawn))
  const missing = drawing && strokes === null
  return (
    <Sheet title={copy.signTitle} onClose={onClose}>
      <p className="mt-1 text-lg leading-snug font-bold">{report.service.name}</p>
      <p className="leading-snug">{copy.signSummary(text.kids.count(totalKids(content)), content.companions ?? 0, servants(content).length)}</p>
      <div className="mt-4">
        {drawing ? <SignaturePad onChange={setStrokes} /> : <SignatureImage strokes={report.signature!} name={name} className="w-full rounded-3xl border-2 border-line" />}
        {!drawing && <button type="button" onClick={() => setDrawing(true)} className="mt-1 min-h-11 font-bold text-primary">{copy.replace}</button>}
        <div role="alert">{checked && missing && <p className="mt-1.5 font-bold text-danger">{copy.drawMissing}</p>}</div>
      </div>
      <p className="mt-2 text-center font-bold">{copy.signAs(text.account.kak(name), copy.posts[report.role!])}</p>
      <p className="mt-3 leading-snug text-muted">{copy.signBody}</p>
      <ErrorNote error={sign.error} className="mt-3" />
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button
          disabled={sign.isPending}
          onClick={() => {
            setChecked(true)
            if (missing) return
            sign.mutate(drawing ? strokes : null, {
              onSuccess: () => {
                toast(copy.signedDone)
                onClose()
              },
            })
          }}
        >
          {sign.isPending ? text.saving : copy.sign}
        </Button>
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </div>
    </Sheet>
  )
}

/** LI-8 dan LI-11: alasannya wajib, supaya pengisinya tahu apa yang harus dibetulkan. */
export function AdjustSheet({ report, onClose }: { report: ServiceReportDetail; onClose: () => void }) {
  const signed = report.status === 'ditandatangani'
  const toast = useToast()
  const [note, setNote] = useState('')
  const [checked, setChecked] = useState(false)
  const error = checked && note.trim() === '' ? copy.noteMissing : null
  const adjust = useAction((api, reason: string) => api.adjustServiceReport(report.service.id, report.version, reason))
  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (note.trim() === '' || adjust.isPending) return
    adjust.mutate(note, {
      onSuccess: () => {
        toast(copy.adjusted)
        onClose()
      },
    })
  }
  return (
    <Sheet title={signed ? copy.openTitle : copy.adjustTitle} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <p className="mt-2 mb-4 text-lg leading-snug">{signed ? copy.openBody : copy.adjustBody}</p>
        <label className="block">
          <span className="mb-1.5 block font-bold">{copy.adjustLabel}</span>
          <textarea
            rows={3}
            maxLength={500}
            placeholder={text.examples.adjust}
            aria-invalid={error !== null}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="w-full rounded-[1.25rem] border-2 border-outline bg-field px-4 py-3 text-lg font-semibold aria-invalid:border-danger"
          />
        </label>
        <div role="alert">{error && <p className="font-bold text-danger">{error}</p>}</div>
        <ErrorNote error={adjust.error} className="mt-3" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button type="submit" tone={signed ? 'danger' : 'primary'} disabled={adjust.isPending}>{adjust.isPending ? text.saving : signed ? copy.open : copy.adjustSend}</Button>
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
        </div>
      </form>
    </Sheet>
  )
}
