import { IdCard, PencilLine } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useToast } from '../components/data'
import { Felt } from '../components/Felt'
import { enterToNext, ErrorNote } from '../components/form'
import { AddressField, EMPTY_KID, KidBirthField, MobileField, ParentFields, SchoolField } from '../components/kidFields'
import { Button, Dismiss, QUIET, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { KidInput, KidSummary } from '../data/api'
import { useAction, useData } from '../data/provider'
import { cardStatus, lacksData } from '../domain/kid'
import { completenessText, text } from '../text/id'

/** AB-14 */
const cardWaits = (kid: KidSummary) => branch.features.cards && cardStatus(kid) === 'belum-diambil'
export const hasNotices = (kid: KidSummary | undefined) => kid !== undefined && (lacksData(kid) || cardWaits(kid))

/** Warnanya berbeda, supaya yang datanya kurang tidak tertukar dengan yang kartunya menunggu diambil. */
const MARKS = {
  data: { icon: PencilLine, felt: 'pencil', tone: 'text-warn', title: completenessText.kurang },
  card: { icon: IdCard, felt: 'idcard', tone: 'text-(--on-blue)', title: text.kids.cardWaiting },
} as const
type Mark = keyof typeof MARKS

/** Di bawah nama anak di dalam daftar, atau di sisi kanan baris daftar hadir (`end`). */
export const KidMarks = ({ data, card, end = false }: Record<Mark, boolean> & { end?: boolean }) => {
  const marks = [data && 'data', card && 'card'].filter((mark) => mark !== false) as Mark[]
  if (marks.length === 0) return null
  return (
    <span className={`mt-0.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-sm leading-snug font-bold ${end ? 'sm:mt-0 sm:flex-col sm:items-end' : ''}`}>
      {marks.map((mark) => {
        const { icon: Icon, tone, title } = MARKS[mark]
        return (
          <span key={mark} className={`inline-flex items-center gap-1 ${tone}`}>
            <Icon size={15} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
            {title}
          </span>
        )
      })}
    </span>
  )
}
export const NoticeMarks = ({ kid, end = false }: { kid: KidSummary | undefined; end?: boolean }) => kid && <KidMarks data={lacksData(kid)} card={cardWaits(kid)} end={end} />

interface Props {
  kid: KidSummary
  onComplete: (kid: KidSummary) => void
}
/** AB-13 dan AB-14: yang perlu ditanyakan atau diberikan selagi anaknya masih di depan kakak. */
export function KidNotices({ kid, onComplete }: Props) {
  const toast = useToast()
  const deliver = useAction((api, cardDelivered: boolean) => api.changeKid(kid.id, { cardDelivered }))
  if (!hasNotices(kid)) return null
  return (
    <ul className="grid gap-2">
      {lacksData(kid) && (
        <Notice mark="data" body={text.attend.askFor(kid.missing)}>
          <button type="button" aria-label={text.attend.completeTitle(kid.name)} className={QUIET} onClick={() => onComplete(kid)}>{text.attend.complete}</button>
        </Notice>
      )}
      {cardWaits(kid) && (
        <Notice mark="card" body={text.attend.cardPrinted} error={<ErrorNote error={deliver.error} className="mt-2" />}>
          <button
            type="button"
            aria-label={`${text.profile.deliveredField}, ${kid.name}`}
            className={QUIET}
            disabled={deliver.isPending}
            onClick={() => deliver.mutate(true, { onSuccess: () => toast(text.saved) })}
          >
            {text.profile.deliveredField}
          </button>
        </Notice>
      )}
    </ul>
  )
}

const Notice = ({ mark, body, error, children }: { mark: Mark; body: string; error?: ReactNode; children: ReactNode }) => (
  <li className="rounded-3xl bg-surface p-3 text-ink">
    <div className="flex items-center gap-3">
      <Felt name={MARKS[mark].felt} className="size-11 max-sm:hidden" />
      <div className="min-w-0 flex-1 leading-snug">
        <p className={`font-bold ${MARKS[mark].tone}`}>{MARKS[mark].title}</p>
        <p className="text-[0.95rem]">{body}</p>
      </div>
      {children}
    </div>
    {error}
  </li>
)

/** Hanya isian yang masih kosong, jadi absennya bisa langsung dilanjutkan. */
export function CompleteKid({ kid, onClose }: { kid: KidSummary; onClose: () => void }) {
  const { today } = useData()
  const toast = useToast()
  // Ditahan, supaya isiannya tidak hilang saat daftar anak diambil ulang selagi kakak mengetik.
  const [missing] = useState(kid.missing)
  const [value, setValue] = useState(EMPTY_KID)
  const [dateError, setDateError] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const set = (change: Partial<KidInput>) => setValue((current) => ({ ...current, ...change }))
  // Hanya yang diisi yang dikirim, jadi kolom lain tidak tersentuh.
  const filled = Object.fromEntries(Object.entries(value).filter(([, item]) => Boolean(item)))
  const save = useAction((api, changes: Partial<KidInput>) => api.changeKid(kid.id, changes))
  const empty = Object.keys(filled).length === 0 && !dateError
  return (
    <Sheet title={text.attend.completeTitle(kid.name)} onClose={onClose}>
      <form
        noValidate
        onKeyDown={enterToNext}
        className="mt-4 space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          setChecked(true)
          if (empty || dateError || save.isPending) return
          save.mutate(filled, {
            onSuccess: () => {
              toast(text.saved)
              onClose()
            },
          })
        }}
      >
        {missing.includes('birth_date') && <KidBirthField value={value} set={set} today={today} checked={checked} onProblem={setDateError} />}
        {missing.includes('parent_name') && <ParentFields value={value} set={set} />}
        {missing.includes('mobile') && <MobileField value={value} set={set} />}
        {missing.includes('address') && <AddressField value={value} set={set} />}
        {missing.includes('school') && <SchoolField value={value} set={set} />}
        <ErrorNote error={save.error} />
        <div role="alert">{checked && empty && <p className="font-bold text-danger">{text.attend.fillOne}</p>}</div>
        <div className="grid gap-3">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? text.saving : text.save}</Button>
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
        </div>
      </form>
    </Sheet>
  )
}
