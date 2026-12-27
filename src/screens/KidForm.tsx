import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, Field, FIELD, FormPage, NameField, SaveBar, TextField, useBack } from '../components/form'
import { BirthField } from '../components/picker'
import { Button, Chip } from '../components/ui'
import { branch } from '../config/current'
import type { KidInput, KidRecord } from '../data/api'
import { useAction, useData, useKid, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { GROUPS, similarKids } from '../domain/kid'
import { ageText, text } from '../text/id'
import { MissingKid } from './KidProfile'

const EMPTY: KidInput = {
  name: '',
  birthDate: null,
  groupName: null,
  parentName: null,
  mobile: null,
  school: null,
  address: null,
}
const FIRST_BIRTH_DATE = '2000-01-01'

export function NewKid() {
  return (
    <FormPage title={text.kidForm.addTitle} fallback="/anak">
      <KidFields initial={EMPTY} />
    </FormPage>
  )
}

export function EditKid() {
  const { kidId = '' } = useParams()
  const { scope } = useData()
  const query = useKid(kidId, scope)
  return (
    <Loaded query={query}>
      {(detail) =>
        detail ? (
          <FormPage title={text.kidForm.editTitle} fallback={`/anak/${kidId}`}>
            <KidFields initial={detail.kid} kid={detail.kid} />
          </FormPage>
        ) : (
          <MissingKid />
        )
      }
    </Loaded>
  )
}

function KidFields({ initial, kid }: { initial: KidInput; kid?: KidRecord }) {
  const { today, scope } = useData()
  const navigate = useNavigate()
  const back = useBack(`/anak/${kid?.id}`)
  const toast = useToast()
  const everyone = useKids(scope).data
  // Isian awal ditahan, supaya pengambilan data ulang tidak menimpa yang sedang diketik.
  const [before] = useState(initial)
  const [value, setValue] = useState(initial)
  const [checked, setChecked] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())
  const set = (change: Partial<KidInput>) => setValue((current) => ({ ...current, ...change }))

  // Hanya kolom yang diubah yang dikirim, jadi perubahan petugas lain di kolom lain tidak tertimpa.
  const save = useAction(async (api, input: KidInput) => {
    if (!kid) return (await api.addKid(input, requestId)).id
    const changes = Object.fromEntries(
      Object.entries(input).filter(([key, item]) => key in EMPTY && item !== before[key as keyof KidInput]),
    )
    if (Object.keys(changes).length > 0) await api.changeKid(kid.id, changes)
    return kid.id
  })

  const nameError = value.name.trim() === '' ? text.kidForm.nameMissing : null
  const [dateError, setDateError] = useState<string | null>(null)
  const nameChanged = value.name.trim() !== before.name.trim()
  const similar = useMemo(
    () => (nameChanged ? similarKids(value.name, everyone ?? [], kid?.id).slice(0, 3) : []),
    [value.name, nameChanged, everyone, kid?.id],
  )
  const groups = before.groupName && !GROUPS.some((g) => g === before.groupName) ? [before.groupName, ...GROUPS] : GROUPS

  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (nameError || dateError || save.isPending) return
    save.mutate(value, {
      onSuccess: (id) => {
        toast(text.saved)
        if (kid) back()
        else navigate(`/anak/${id}`, { replace: true })
      },
    })
  }

  return (
    <form noValidate onSubmit={submit}>
      {!kid && <p className="mb-3 text-muted">{text.kidForm.nameFirst}</p>}
      <div className="card space-y-5 p-5">
        <NameField
          label={text.kidForm.name}
          value={value.name}
          onValue={(name) => set({ name })}
          error={checked ? nameError : null}
          hint={
            similar.length > 0 && (
              <div className="rounded-2xl bg-warn-soft px-4 py-3 text-warn">
                <p className="font-bold">{text.kidForm.similar}</p>
                <ul>
                  {similar.map((item) => (
                    <li key={item.id}>
                      <Link to={`/anak/${item.id}`} className="inline-flex min-h-11 items-center font-extrabold underline underline-offset-4">
                        {item.name}, {ageText(ageOn(item.birthDate, today))}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )
          }
        />
        <BirthField
          label={text.profile.birthDate}
          min={FIRST_BIRTH_DATE}
          max={today}
          value={value.birthDate}
          outOfRange={text.kidForm.dateInvalid}
          checked={checked}
          onChange={(birthDate, problem) => {
            set({ birthDate })
            setDateError(problem)
          }}
          hint={value.birthDate && <p className="font-bold text-muted">{ageText(ageOn(value.birthDate, today))}</p>}
        />
        {branch.features.groups && (
          <div role="group" aria-label={text.kids.group}>
            <p className="mb-1.5 font-bold">{text.kids.group}</p>
            <div className="flex flex-wrap gap-2">
              {groups.map((group) => (
                <Chip key={group} active={value.groupName === group} onClick={() => set({ groupName: value.groupName === group ? null : group })}>
                  {group}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <NameField label={text.profile.parent} value={value.parentName ?? ''} onValue={(name) => set({ parentName: name || null })} />
        <TextField
          label={text.profile.mobile}
          inputMode="numeric"
          value={value.mobile ?? ''}
          onChange={(event) => set({ mobile: event.target.value.replace(/\D/g, '') || null })}
        />
        <NameField label={text.profile.school} kind="hal" value={value.school ?? ''} onValue={(school) => set({ school: school || null })} />
        <Field label={text.profile.address}>
          {(props) => (
            <textarea
              {...props}
              rows={3}
              value={value.address ?? ''}
              onChange={(event) => set({ address: event.target.value || null })}
              className={`${FIELD} py-3`}
            />
          )}
        </Field>
      </div>
      <SaveBar>
        <ErrorNote error={save.error} className="mb-3" />
        {checked && (nameError ?? dateError) && <p className="mb-2 text-center font-bold text-danger">{nameError ?? dateError}</p>}
        <Button type="submit" disabled={save.isPending} className="w-full">
          {save.isPending ? text.saving : text.save}
        </Button>
      </SaveBar>
    </form>
  )
}
