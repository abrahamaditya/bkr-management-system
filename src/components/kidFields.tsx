import type { KidInput } from '../data/api'
import { ageOn } from '../domain/age'
import { ageText, text } from '../text/id'
import { Field, FIELD, NameField, PhoneField } from './form'
import { BirthField } from './picker'

// Isian data anak, sama di form anak dan di Lengkapi Data pada layar absen.
interface Props {
  value: KidInput
  set: (change: Partial<KidInput>) => void
}
export const EMPTY_KID: KidInput = {
  name: '',
  birthDate: null,
  groupName: null,
  fatherName: null,
  motherName: null,
  guardianName: null,
  mobile: null,
  school: null,
  address: null,
  oneTime: false,
}
const FIRST_BIRTH_DATE = '2000-01-01'

export const KidBirthField = ({ value, set, today, checked, onProblem }: Props & { today: string; checked: boolean; onProblem: (problem: string | null) => void }) => (
  <BirthField
    label={text.profile.birthDate}
    min={FIRST_BIRTH_DATE}
    max={today}
    value={value.birthDate}
    outOfRange={text.kidForm.dateInvalid}
    checked={checked}
    note={value.birthDate && ageText(ageOn(value.birthDate, today))}
    onChange={(birthDate, problem) => {
      set({ birthDate })
      onProblem(problem)
    }}
  />
)
export const ParentFields = ({ value, set }: Props) => (
  <>
    <div className="grid gap-5 sm:grid-cols-2">
      <NameField label={text.profile.father} placeholder={text.examples.father} value={value.fatherName ?? ''} onValue={(name) => set({ fatherName: name || null })} />
      <NameField label={text.profile.mother} placeholder={text.examples.mother} value={value.motherName ?? ''} onValue={(name) => set({ motherName: name || null })} />
    </div>
    <NameField
      label={text.profile.guardian}
      placeholder={text.examples.guardian}
      value={value.guardianName ?? ''}
      onValue={(name) => set({ guardianName: name || null })}
    />
  </>
)
export const MobileField = ({ value, set }: Props) => <PhoneField value={value.mobile} onValue={(mobile) => set({ mobile })} />
export const AddressField = ({ value, set }: Props) => (
  <Field label={text.profile.address}>
    {(props) => (
      <textarea
        {...props}
        rows={3}
        placeholder={text.examples.address}
        value={value.address ?? ''}
        onChange={(event) => set({ address: event.target.value || null })}
        className={`${FIELD} py-3`}
      />
    )}
  </Field>
)
export const SchoolField = ({ value, set }: Props) => (
  <NameField label={text.kidForm.school} placeholder={text.examples.school} kind="hal" value={value.school ?? ''} onValue={(school) => set({ school: school || null })} />
)
