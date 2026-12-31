import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { changedFrom, EntryForm, FormPage, NameField, Section, useBack } from '../components/form'
import { groupLook } from '../components/groupLook'
import { AddressField, EMPTY_KID, KidBirthField, MobileField, ParentFields, SchoolField } from '../components/kidFields'
import { Puppet } from '../components/Puppet'
import { choiceLook } from '../components/ui'
import { branch } from '../config/current'
import type { KidInput, KidRecord } from '../data/api'
import { useRecorder } from '../data/attendance'
import { useAction, useData, useKid, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { GROUPS, similarKids } from '../domain/kid'
import { nameCase } from '../domain/name'
import { ageText, text } from '../text/id'
import { MissingKid } from './KidProfile'

/** KR-5: cukup salah satunya. */
const hasParent = (kid: KidInput) => Boolean(kid.fatherName || kid.motherName || kid.guardianName)

/** Dititipkan layar absen lewat riwayat halaman, bukan lewat alamatnya, jadi nama anaknya tidak ikut tertulis di sana. */
export interface FromAttend {
  serviceId: string
  /** AB-15 */
  late: boolean
  name: string
}

export function NewKid() {
  const from = useLocation().state as FromAttend | null
  return (
    <FormPage title={text.kidForm.addTitle} fallback="/anak" wide>
      <KidFields initial={from ? { ...EMPTY_KID, name: nameCase(from.name) } : EMPTY_KID} from={from} />
    </FormPage>
  )
}

export function EditKid() {
  const { kidId = '' } = useParams()
  const { scope } = useData()
  const query = useKid(kidId, scope)
  return (
    <Loaded page query={query}>
      {(detail) =>
        detail ? (
          <FormPage title={text.kidForm.editTitle} fallback={`/anak/${kidId}`} wide>
            <KidFields initial={detail.kid} kid={detail.kid} />
          </FormPage>
        ) : (
          <MissingKid />
        )
      }
    </Loaded>
  )
}

const nothing = () => {}

function KidFields({ initial, kid, from = null }: { initial: KidInput; kid?: KidRecord; from?: FromAttend | null }) {
  const { today, scope } = useData()
  const navigate = useNavigate()
  const back = useBack(from ? `/absen/${from.serviceId}` : `/anak/${kid?.id}`)
  const toast = useToast()
  const everyone = useKids(scope).data
  // Isian awal ditahan, supaya pengambilan data ulang tidak menimpa yang sedang diketik.
  const [before] = useState(initial)
  const [value, setValue] = useState(initial)
  const [checked, setChecked] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())
  const recorder = useRecorder(from?.serviceId ?? '', nothing, from?.late)
  const set = (change: Partial<KidInput>) => setValue((current) => ({ ...current, ...change }))

  // Hanya kolom yang diubah yang dikirim, jadi perubahan petugas lain di kolom lain tidak tertimpa.
  const save = useAction(async (api, input: KidInput) => {
    if (!kid) {
      const { id } = await api.addKid(input, requestId)
      const answer = from && (await recorder.record(id, 'Manual'))
      return { id, attended: answer?.kind === 'recorded' || answer?.kind === 'already' }
    }
    const changes = Object.fromEntries(
      Object.entries(input).filter(([key, item]) => key in EMPTY_KID && item !== before[key as keyof KidInput]),
    )
    if (Object.keys(changes).length > 0) await api.changeKid(kid.id, changes)
    return { id: kid.id, attended: false }
  })

  const nameError = value.name.trim() === '' ? text.kidForm.nameMissing : null
  const [dateError, setDateError] = useState<string | null>(null)
  const nameChanged = value.name.trim() !== (kid?.name.trim() ?? '')
  const similar = useMemo(
    () => (nameChanged ? similarKids(value.name, everyone ?? [], kid?.id).slice(0, 3) : []),
    [value.name, nameChanged, everyone, kid?.id],
  )
  const groups = before.groupName && !GROUPS.some((g) => g === before.groupName) ? [before.groupName, ...GROUPS] : GROUPS

  const done = {
    kid: value.name.trim() !== '' && value.birthDate !== null && (value.oneTime || (value.school !== null && (!branch.features.groups || value.groupName !== null))),
    parents: hasParent(value) && value.mobile !== null && value.address !== null,
  }
  return (
    <EntryForm
      // Nama saja cepat ditulis lagi, jadi belum perlu ditanyakan.
      unsaved={changedFrom(before, value, kid ? undefined : 'name') || dateError !== null}
      invalid={nameError !== null || dateError !== null}
      saving={save.isPending}
      error={save.error}
      label={from ? text.kidForm.saveAttend : undefined}
      onCheck={() => setChecked(true)}
      onSave={(leave) =>
        save.mutate(value, {
          onSuccess: ({ id, attended }) => {
            toast(!from ? text.saved : attended ? text.kidForm.attended(value.name.trim()) : text.kidForm.notAttended)
            leave(() => (kid || from ? back() : navigate(`/anak/${id}`, { replace: true })))
          },
        })
      }
    >
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title={text.kidForm.sections.kid} icon="cake" tint="pink" done={done.kid}>
          <NameField
            label={text.kidForm.name}
            placeholder={text.examples.kid}
            must
            // Di HP keyboardnya langsung menutupi setengah layar, jadi hanya di laptop.
            autoFocus={!kid && !from && window.matchMedia?.('(pointer: fine)').matches}
            value={value.name}
            onValue={(name) => set({ name })}
            error={checked ? nameError : null}
            hint={
              similar.length > 0 && (
                <div className="rounded-3xl bg-warn-soft px-4 py-3 text-warn">
                  <p className="font-bold">{text.kidForm.similar}</p>
                  <ul>
                    {similar.map((item) => (
                      <li key={item.id}>
                        <Link to={`/anak/${item.id}`} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                          {item.name}, {ageText(ageOn(item.birthDate, today))}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            }
          />
          <KidBirthField value={value} set={set} today={today} checked={checked} onProblem={setDateError} />
          <SchoolField value={value} set={set} />
          {branch.features.groups && (
            <div role="group" aria-label={text.kids.group}>
              <p className="mb-1.5 font-bold">{text.kids.group}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {groups.map((group) => (
                  <GroupTile key={group} name={group} active={value.groupName === group} onClick={() => set({ groupName: value.groupName === group ? null : group })} />
                ))}
              </div>
            </div>
          )}
          <div role="group" aria-label={text.kids.status}>
            <p className="mb-1.5 font-bold">{text.kids.status}</p>
            <div className="grid grid-cols-2 gap-3">
              {[false, true].map((oneTime) => (
                <button
                  key={String(oneTime)}
                  type="button"
                  aria-pressed={value.oneTime === oneTime}
                  onClick={() => set({ oneTime })}
                  className={`min-h-13 rounded-[1.25rem] px-2 text-lg leading-tight font-bold max-[379px]:text-base ${choiceLook(value.oneTime === oneTime)}`}
                >
                  {oneTime ? text.kids.oneTime : text.kids.regular}
                </button>
              ))}
            </div>
          </div>
        </Section>
        <Section title={text.kidForm.sections.parents} icon="heart" tint="amber" done={done.parents}>
          <ParentFields value={value} set={set} />
          <MobileField value={value} set={set} />
          <AddressField value={value} set={set} />
        </Section>
      </div>
    </EntryForm>
  )
}

function GroupTile({ name, active, onClick }: { name: string; active: boolean; onClick: () => void }) {
  const look = groupLook(name) ?? { tint: 'cyan', puppet: 'beanie' }
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex flex-col items-center rounded-[1.4rem] px-2 pt-2.5 pb-2 text-center leading-tight font-bold ${choiceLook(active)}`}
    >
      <span className="mb-1.5">{name}</span>
      <Puppet {...look} mood={active ? 'happy' : 'open'} place="choice" />
    </button>
  )
}
