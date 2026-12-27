import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, FormPage, NameField, SaveBar, TagField, TextField, Toggle, useBack } from '../components/form'
import { BirthField } from '../components/picker'
import { Button } from '../components/ui'
import { branch } from '../config/current'
import type { HelperInput, HelperRecord } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useHelper, useHelpers } from '../data/roster'
import { DUTIES, optionsWith, TEAMS } from '../domain/helper'
import { text } from '../text/id'
import { MissingHelper } from './Helpers'

const EMPTY: HelperInput = { name: '', mobile: null, birthDate: null, duties: [], teams: [], active: true }
const FIRST_BIRTH_DATE = '1930-01-01'

export const NewHelper = () => (
  <FormPage title={text.helpers.addTitle} fallback="/pembina">
    <Fields initial={EMPTY} />
  </FormPage>
)

export function EditHelper() {
  const { helperId = '' } = useParams()
  return (
    <Loaded query={useHelper(helperId)}>
      {(detail) =>
        detail ? (
          <FormPage title={text.helpers.editTitle} fallback={`/pembina/${helperId}`}>
            <Fields initial={detail.helper} helper={detail.helper} />
          </FormPage>
        ) : (
          <MissingHelper />
        )
      }
    </Loaded>
  )
}

function Fields({ initial, helper }: { initial: HelperInput; helper?: HelperRecord }) {
  const { today } = useData()
  const navigate = useNavigate()
  const back = useBack(`/pembina/${helper?.id}`)
  const toast = useToast()
  const everyone = useHelpers().data ?? []
  // Isian awal ditahan, supaya pengambilan data ulang tidak menimpa yang sedang diketik.
  const [value, setValue] = useState(initial)
  const [checked, setChecked] = useState(false)
  const set = (change: Partial<HelperInput>) => setValue((current) => ({ ...current, ...change }))
  const save = useAction(async (api, { name, mobile, birthDate, duties, teams, active }: HelperInput) => {
    const input = { name, mobile, birthDate, duties, teams, active }
    return (await (helper ? api.changeHelper(helper.id, input) : api.addHelper(input))).id
  })
  const nameError = value.name.trim() === '' ? text.helpers.nameMissing : null
  const [dateError, setDateError] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (nameError || dateError || save.isPending) return
    save.mutate(value, {
      onSuccess: (id) => {
        toast(text.saved)
        if (helper) back()
        else navigate(`/pembina/${id}`, { replace: true })
      },
    })
  }

  return (
    <form noValidate onSubmit={submit}>
      <div className="card space-y-5 p-5">
        <NameField
          label={text.helpers.name}
          value={value.name}
          onValue={(name) => set({ name })}
          error={checked ? nameError : null}
          hint={branch.features.serviceSchedule && <p className="text-muted">{text.helpers.nameHint}</p>}
        />
        <TextField
          label={text.profile.mobile}
          inputMode="numeric"
          value={value.mobile ?? ''}
          onChange={(event) => set({ mobile: event.target.value.replace(/\D/g, '') || null })}
        />
        <BirthField
          label={text.profile.birthDate}
          min={FIRST_BIRTH_DATE}
          max={today}
          value={value.birthDate}
          outOfRange={text.helpers.dateInvalid}
          checked={checked}
          onChange={(birthDate, problem) => {
            set({ birthDate })
            setDateError(problem)
          }}
        />
        {/* Pasukan dan tugas hanya dipakai untuk menyusun jadwal, jadi tidak ada di Arcadia. */}
        {branch.features.serviceSchedule && (
          <>
            <TagField
              label={text.helpers.teams}
              addLabel={text.helpers.otherTeam}
              options={optionsWith(TEAMS, everyone.flatMap((item) => item.teams))}
              value={value.teams}
              onChange={(teams) => set({ teams })}
            />
            <TagField
              label={text.helpers.duties}
              addLabel={text.helpers.otherDuty}
              options={optionsWith(DUTIES, everyone.flatMap((item) => item.duties))}
              value={value.duties}
              onChange={(duties) => set({ duties })}
            />
          </>
        )}
        <Toggle label={text.helpers.active} body={branch.features.serviceSchedule ? text.helpers.activeBody : text.helpers.activeBodyPlain} checked={value.active} onChange={(active) => set({ active })} />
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
