import { ArrowLeft, LockKeyhole, Pencil } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Asker, Greeters, KidTrio } from '../components/Art'
import type { PuppetName } from '../components/Puppet'
import { FIELD, NameInput } from '../components/form'
import { PartsInput, toParts, type DateParts } from '../components/picker'
import { Button, Chip, ROUND } from '../components/ui'
import { branch } from '../config/current'
import { cleanNickname, FIRST_BIRTH_YEAR, nicknameChoices, toBirthDate, type Profile } from '../domain/account'
import { ageOn } from '../domain/age'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { errorText } from '../lib/connection'
import { text, type ErrorCode } from '../text/id'
import { Backdrop } from './Backdrop'
import { useSession } from './session'

const copy = text.onboarding
const FIELDS = ['fullName', 'nickname', 'birthDate', 'address'] as const
type FieldName = (typeof FIELDS)[number]
const REVIEW = FIELDS.length + 1
const ASKERS: PuppetName[] = ['curls', 'braids', 'glasses']

interface Draft extends Omit<Profile, 'birthDate'>, DateParts {}
const toDraft = ({ birthDate, ...rest }: Profile): Draft => ({ ...rest, ...toParts(birthDate) })

/** null berarti isiannya sudah benar. */
function mistake(draft: Draft, field: FieldName): string | null {
  if (field === 'fullName') return draft.fullName.trim() ? null : copy.fullName.missing
  if (field === 'nickname') return cleanNickname(draft.nickname) ? null : copy.nickname.missing
  if (field === 'address') return draft.address.trim() ? null : copy.address.missing
  if (!draft.day || !draft.month || draft.year.length !== 4) return copy.birthDate.missing
  const date = toBirthDate(draft.day, draft.month, draft.year)
  if (!date) return copy.birthDate.impossible
  return Number(draft.year) < FIRST_BIRTH_YEAR || date > jakartaDate(new Date()) ? copy.birthDate.outOfRange : null
}

/**
 * Satu pertanyaan per layar. Nomor layarnya ada di alamat, jadi tombol kembali di HP mundur satu pertanyaan
 * dan tidak menutup aplikasi.
 */
export function Onboarding({ initial, email, fromGoogle = false }: { initial: Profile; email?: string; fromGoogle?: boolean }) {
  const { sendProfile, signOut } = useSession()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { key } = useLocation()
  const [draft, setDraft] = useState(() => toDraft(initial))
  const [checked, setChecked] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<ErrorCode | null>(null)

  const titleId = useId()
  const firstOpen = FIELDS.findIndex((field) => mistake(draft, field) !== null) + 1 || REVIEW
  const asked = Number(params.get('langkah'))
  const step = Number.isInteger(asked) && asked > 0 ? Math.min(asked, firstOpen) : 0
  const previous = useRef(step)
  const backward = step < previous.current
  useEffect(() => {
    previous.current = step
    if (step === REVIEW) setReviewed(true)
  }, [step])

  const go = (to: number, replace = false) => {
    setChecked(false)
    setFailure(null)
    setParams({ langkah: String(to) }, { replace })
  }
  const back = () => {
    setChecked(false)
    if (key !== 'default') navigate(-1)
    else if (step > 1) go(step - 1, true)
    else setParams({}, { replace: true })
  }
  const set = (change: Partial<Draft>) => {
    setChecked(false)
    setDraft((now) => ({ ...now, ...change }))
  }

  async function send() {
    if (busy) return
    setBusy(true)
    setFailure(null)
    const error = await sendProfile({
      fullName: draft.fullName.trim(),
      nickname: cleanNickname(draft.nickname),
      birthDate: toBirthDate(draft.day, draft.month, draft.year)!,
      address: draft.address.trim(),
    }).catch(() => 'offline' as const)
    if (error) {
      setFailure(error)
      setBusy(false)
    } else setParams({}, { replace: true })
  }

  if (step === 0)
    return (
      <Backdrop top={<Greeters className="mx-auto w-88 max-w-full" />}>
        <div className="flex flex-col items-center text-center">
          <h1 className="text-4xl leading-tight font-extrabold">{copy.title(branch.name)}</h1>
          <p className="mt-2 max-w-sm text-xl text-balance">{copy.body}</p>
          <Button onClick={() => go(1)} className="mt-7 min-h-14 w-full max-w-sm text-xl">{copy.start}</Button>
          <p className="mt-6 max-w-full break-words text-muted">
            {email && copy.signedInAs(email)}
            <button type="button" onClick={() => void signOut()} className="ml-1 min-h-11 px-2 font-bold text-primary">{copy.changeAccount}</button>
          </p>
        </div>
      </Backdrop>
    )

  const field = FIELDS[step - 1]
  const top = (
    <>
      <header className="flex items-center gap-3">
        <button type="button" aria-label={text.back} onClick={back} className={ROUND}>
          <ArrowLeft size={24} strokeWidth={3} aria-hidden="true" />
        </button>
        <div
          role="progressbar"
          aria-label={copy.progress}
          aria-valuemin={0}
          aria-valuemax={REVIEW}
          aria-valuenow={step}
          aria-valuetext={copy.step(step, REVIEW)}
          className="h-5 flex-1 overflow-hidden rounded-full bg-track"
        >
          <div className="h-full rounded-full bg-primary-face transition-[width] duration-300" style={{ width: `${(step / REVIEW) * 100}%` }} />
        </div>
      </header>
      <div key={step} className={`mt-5 ${backward ? 'animate-backward' : 'animate-forward'}`}>
        <Bubble id={titleId} puppet={field ? ASKERS[(step - 1) % ASKERS.length]! : 'braids'}>{field ? copy[field].question : copy.review}</Bubble>
      </div>
    </>
  )
  return (
    <Backdrop top={top} tall>
      <div key={step} className={backward ? 'animate-backward' : 'animate-forward'}>
        {field ? (
          <Question
            key={field}
            field={field}
            titleId={titleId}
            draft={draft}
            set={set}
            hint={field === 'fullName' && fromGoogle && draft.fullName === initial.fullName ? copy.fullName.fromGoogle : null}
            error={checked ? mistake(draft, field) : null}
            onSubmit={() => {
              if (mistake(draft, field)) setChecked(true)
              else go(reviewed ? REVIEW : step + 1)
            }}
          />
        ) : (
          <Review titleId={titleId} draft={draft} busy={busy} failure={failure} onEdit={go} onSend={() => void send()} />
        )}
      </div>
    </Backdrop>
  )
}

const Bubble = ({ id, puppet, children }: { id: string; puppet: PuppetName; children: ReactNode }) => (
  <div className="flex items-end gap-4">
    <Asker puppet={puppet} className="w-26 shrink-0" />
    <div className="paper relative mb-8 flex-1 rounded-[1.75rem] bg-surface px-5 py-4 before:absolute before:bottom-6 before:-left-2 before:size-5 before:rotate-45 before:rounded-bl-sm before:bg-surface">
      <h1 id={id} className="relative text-2xl leading-tight">{children}</h1>
    </div>
  </div>
)

const BIG = `${FIELD} min-h-15! text-xl!`

function Question({
  field,
  titleId: id,
  draft,
  set,
  hint,
  error,
  onSubmit,
}: {
  field: FieldName
  titleId: string
  draft: Draft
  set: (change: Partial<Draft>) => void
  hint: string | null
  error: string | null
  onSubmit: () => void
}) {
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true })
  }, [])
  const described = { 'aria-labelledby': id, 'aria-describedby': `${id}-info`, 'aria-invalid': Boolean(error) }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
    form.current?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true })
  }
  const nickname = cleanNickname(draft.nickname)
  const birthDate = toBirthDate(draft.day, draft.month, draft.year)
  const age = birthDate && Number(draft.year) >= FIRST_BIRTH_YEAR ? ageOn(birthDate, jakartaDate(new Date())) : null
  const info = error ?? hint ?? (field === 'birthDate' && age ? copy.birthDate.age(age.years) : null)
  return (
    <form ref={form} noValidate onSubmit={submit}>
      {field === 'fullName' && (
        <NameInput
          {...described}
          className={BIG}
          value={draft.fullName}
          placeholder={text.examples.helper}
          maxLength={100}
          autoComplete="name"
          enterKeyHint="next"
          onValue={(fullName) => set({ fullName })}
        />
      )}
      {field === 'nickname' && (
        <>
          <div className={`flex items-center rounded-[1.25rem] border-2 bg-field focus-within:border-primary ${error ? 'border-danger' : 'border-outline'}`}>
            <span className="pl-4 text-xl font-bold text-muted" aria-hidden="true">Kak</span>
            <NameInput
              {...described}
              className="min-h-14 min-w-0 flex-1 rounded-2xl bg-transparent pr-4 pl-2 text-xl font-semibold outline-none"
              value={draft.nickname}
              placeholder={text.examples.nickname}
              maxLength={30}
              autoComplete="nickname"
              enterKeyHint="next"
              onValue={(nickname) => set({ nickname })}
            />
          </div>
          <div role="group" aria-label={copy.nickname.choices} className="mt-3 flex flex-wrap gap-2 empty:hidden">
            {nicknameChoices(draft.fullName).map((name) => (
              <Chip key={name} active={nickname === name} onClick={() => set({ nickname: name })}>{name}</Chip>
            ))}
          </div>
        </>
      )}
      {field === 'birthDate' && (
        <div role="group" aria-labelledby={id} aria-describedby={`${id}-info`}>
          <PartsInput value={draft} onChange={set} className={BIG} />
        </div>
      )}
      {field === 'address' && (
        <>
          <textarea
            {...described}
            rows={3}
            className={`${BIG} py-3 leading-snug`}
            value={draft.address}
            maxLength={300}
            placeholder={text.examples.address}
            autoComplete="street-address"
            onChange={(event) => set({ address: event.target.value })}
          />
          <p className="mt-2 flex items-center gap-2 font-semibold">
            <LockKeyhole size={18} strokeWidth={2.8} aria-hidden="true" className="shrink-0" />
            {copy.address.private}
          </p>
        </>
      )}

      <p id={`${id}-info`} role={error ? 'alert' : undefined} className={`mt-3 rounded-2xl px-4 py-2.5 font-bold empty:hidden ${error ? 'bg-danger-soft text-danger-edge' : 'bg-tile'}`}>
        {info}
      </p>
      <Button type="submit" className="mt-5 min-h-14 w-full text-xl">{copy.next}</Button>
      {field === 'nickname' && (
        <div className="mt-8 flex flex-col items-center">
          <p key={nickname} aria-live="polite" className="relative max-w-full animate-pop rounded-full bg-tile px-6 py-2.5 text-center font-display text-xl font-bold break-words">
            {copy.nickname.hello(nickname)}
          </p>
          <KidTrio className="w-52" />
        </div>
      )}
    </form>
  )
}

function Review({ titleId: id, draft, busy, failure, onEdit, onSend }: { titleId: string; draft: Draft; busy: boolean; failure: ErrorCode | null; onEdit: (step: number) => void; onSend: () => void }) {
  const values: Record<FieldName, string> = {
    fullName: draft.fullName.trim(),
    nickname: text.account.kak(cleanNickname(draft.nickname)),
    birthDate: formatMediumDate(toBirthDate(draft.day, draft.month, draft.year)!),
    address: draft.address.trim(),
  }
  return (
    <section aria-labelledby={id}>
      <dl className="card divide-y divide-line">
        {FIELDS.map((field, i) => (
          <div key={field} className="flex items-center gap-3 py-2.5 pr-2 pl-5">
            <div className="min-w-0 flex-1">
              <dt className="text-muted">{copy[field].label}</dt>
              <dd className="text-lg leading-snug font-bold break-words">{values[field]}</dd>
            </div>
            <dd>
              <button type="button" disabled={busy} aria-label={copy.editField(copy[field].label)} onClick={() => onEdit(i + 1)} className="inline-flex size-12 items-center justify-center rounded-full text-primary hover:bg-canvas">
                <Pencil size={20} strokeWidth={2.8} aria-hidden="true" />
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <div role="alert">
        {failure && <p className="mt-4 rounded-3xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">{errorText(failure)}</p>}
      </div>
      <Button disabled={busy} onClick={onSend} className="mt-5 min-h-14 w-full text-xl">{busy ? copy.sending : copy.send}</Button>
    </section>
  )
}
