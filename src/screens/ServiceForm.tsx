import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, useToast } from '../components/data'
import { changedFrom, EntryForm, ErrorNote, Field, FormPage, NameField, Section, Toggle, useLeave } from '../components/form'
import { DateField, Select, TimeField } from '../components/picker'
import { ServiceTile } from '../components/ServiceTile'
import { Button, Dismiss, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { Service, ServiceInput } from '../data/api'
import { useAttendance } from '../data/attendance'
import { useAction, useData, useNow, useServices } from '../data/provider'
import { attendanceWindow, serviceStatus } from '../domain/attendance'
import { attendanceCategory } from '../domain/points'
import { SERVICE_PRESETS } from '../domain/service'
import { dotted, formatClock } from '../domain/time'
import { categoryText, text } from '../text/id'

const PRESETS = SERVICE_PRESETS[branch.id]
const hasPoints = branch.features.points
/** Di HP pilihannya yang banyak berderet ke bawah, satu ibadah satu baris, supaya jam dan namanya tidak bertumpuk. */
const MANY = PRESETS.length > 6
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function NewService() {
  const { today } = useData()
  return (
    <FormPage title={text.serviceForm.addTitle} fallback="/kegiatan" wide>
      <ServiceFields initial={{ name: '', date: today, time: '' }} />
    </FormPage>
  )
}

export function EditService() {
  const { serviceId = '' } = useParams()
  const query = useAttendance(serviceId)
  return (
    <FormPage title={text.serviceForm.editTitle} fallback="/kegiatan" wide>
      <Loaded query={query}>
        {(data) => {
          if (!data) return <p className="py-10 text-center text-lg font-bold text-muted">{text.errors.sudah_tidak_ada}</p>
          const { service } = data
          return service.locked ? (
            <p className="rounded-3xl bg-warn-soft px-4 py-3 text-lg font-bold text-warn">{text.serviceForm.lockedBody(service.scope)}</p>
          ) : (
            <ServiceFields
              initial={{ name: service.name, date: service.date, time: service.time, incomplete: service.incomplete, mergedIntoId: service.mergedInto?.id ?? null }}
              service={service}
            />
          )
        }}
      </Loaded>
    </FormPage>
  )
}

function ServiceFields({ initial, service }: { initial: ServiceInput; service?: Service }) {
  const { currentScope, setScope } = useData()
  const { role } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [value, setValue] = useState(initial)
  const [merging, setMerging] = useState(Boolean(initial.mergedIntoId))
  const [confirmMerge, setConfirmMerge] = useState<{ leave: (go: () => void) => void } | null>(null)
  const [other, setOther] = useState(initial.name !== '' && !PRESETS.some((preset) => preset.name === initial.name))
  const [checked, setChecked] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const problem = useId()
  const set = (change: Partial<ServiceInput>) => setValue((current) => ({ ...current, ...change }))

  // KG-5: di MDL tahunnya mengikuti tanggal. KG-4: di Arcadia mengikuti periodenya.
  const scope = hasPoints ? (service?.scope ?? currentScope) : value.date.slice(0, 4)
  const sameDay = (useServices(scope).data ?? []).filter((item) => item.date === value.date && item.id !== service?.id)
  const twins = sameDay.filter((item) => sameName(item.name, value.name))
  // KG-13: hanya kegiatan di tanggal yang sama yang tidak sedang digabung, dan kegiatan ini sendiri tidak menjadi tujuan gabung kegiatan lain.
  const hasMergedChildren = Boolean(service && sameDay.some((item) => item.mergedInto?.id === service.id))
  const mergeTargets = sameDay
    .filter((item) => !item.mergedInto)
    .sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name, 'id'))
  const canMerge = Boolean(branch.features.mergedService && service && role === 'superadmin' && !hasMergedChildren && (mergeTargets.length > 0 || merging))
  const chosenTarget = mergeTargets.find((item) => item.id === value.mergedIntoId) ?? (service?.mergedInto?.id === value.mergedIntoId ? service?.mergedInto : undefined)

  const save = useAction((api, input: ServiceInput) => (service ? api.changeService(service.id, input) : api.addService(input)))
  const errors = {
    name: value.name.trim() === '' ? (other ? text.serviceForm.otherMissing : text.serviceForm.nameMissing) : null,
    date: value.date === '' ? text.serviceForm.dateMissing : null,
    time: value.time === '' ? text.serviceForm.timeMissing : null,
    merged: canMerge && merging && !value.mergedIntoId ? text.serviceForm.mergedMissing : null,
  }
  const window = value.date && value.time ? attendanceWindow(value) : null
  // KG-11
  const now = useNow()
  const ended = branch.features.incompleteAttendance && service && !merging && !service.mergedInto && window && serviceStatus(value, now) === 'ended'
  // PO-4
  const from = attendanceCategory(initial.name)
  const to = attendanceCategory(value.name)
  const moves = hasPoints && service && service.present > 0 && from !== to && value.name.trim() !== ''

  const submitSave = (leave: (go: () => void) => void) =>
    save.mutate(
      { ...value, name: value.name.trim(), ...(branch.features.mergedService && service && role === 'superadmin' && { mergedIntoId: merging ? (value.mergedIntoId ?? null) : null }) },
      {
        onSuccess: ({ scope: nextScope }) => {
          setConfirmMerge(null)
          toast(text.saved)
          setScope(nextScope)
          leave(() => navigate('/kegiatan', { replace: true }))
        },
      },
    )

  function pick(name: string, time: string | null) {
    setOther(false)
    // KG-3: jam terisi otomatis dan masih bisa diubah. Jam dari pilihan sebelumnya tidak terbawa ke kegiatan yang jamnya tidak tetap.
    const auto = !service && value.time === PRESETS.find((preset) => preset.name === value.name)?.time
    set(time ? { name, time } : auto ? { name, time: '' } : { name })
  }

  return (
    <EntryForm
      // Untuk kegiatan baru, yang perlu dijaga hanya nama yang diketik sendiri.
      unsaved={service ? changedFrom(initial, { ...value, mergedIntoId: merging ? (value.mergedIntoId ?? null) : null }) : other && value.name.trim() !== ''}
      invalid={Boolean(errors.name || errors.date || errors.time || errors.merged)}
      saving={save.isPending}
      error={save.error}
      note={!save.error && twins.length > 0 && text.serviceForm.existsAt(twins[0]!.name, twins.map((item) => dotted(item.time)).sort())}
      onCheck={() => setChecked(true)}
      onSave={(leave) => {
        if (canMerge && merging && value.mergedIntoId && value.mergedIntoId !== initial.mergedIntoId) {
          setConfirmMerge({ leave })
          return
        }
        submitSave(leave)
      }}
    >
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title={text.serviceForm.name} icon="calendar" tint="purple" done={!errors.name}>
          <div role="group" aria-label={text.serviceForm.name} aria-describedby={problem} tabIndex={-1} data-wrong={checked && errors.name && !other ? '' : undefined} className="outline-none">
            <div className={`grid gap-2 ${MANY ? 'grid-cols-2 max-sm:gap-1.5 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {PRESETS.map(({ name, time }) => (
                <ServiceTile
                  key={name}
                  row={MANY}
                  name={name}
                  time={time ? dotted(time) : undefined}
                  note={sameDay.some((item) => sameName(item.name, name)) && text.serviceForm.exists}
                  active={!other && value.name === name}
                  onClick={() => pick(name, time)}
                />
              ))}
              <ServiceTile
                row={MANY}
                name={text.serviceForm.other}
                active={other}
                onClick={() => {
                  if (!other) pick('', null)
                  setOther(true)
                }}
              />
            </div>
            <p id={problem} className="mt-2 font-bold text-danger empty:hidden">{checked && !other && errors.name}</p>
          </div>
          {other && (
            <NameField
              label={text.serviceForm.otherLabel}
              placeholder={text.examples.service}
              kind="hal"
              autoFocus={value.name === ''}
              value={value.name}
              onValue={(name) => set({ name })}
              error={checked ? errors.name : null}
            />
          )}
          {moves && (
            <p className="rounded-3xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.serviceForm.moves(service.present, categoryText[to])}</p>
          )}
        </Section>
        <Section title={text.serviceForm.when} icon="clock" tint="cyan" done={!errors.date && !errors.time && !errors.merged}>
          <DateField
            label={text.serviceForm.date}
            value={value.date}
            onChange={(date) => {
              setMerging(false)
              set({ date, mergedIntoId: null })
            }}
            error={checked ? errors.date : null}
            hint={hasPoints && !service && <p className="text-muted">{text.serviceForm.period(currentScope)}</p>}
          />
          <TimeField
            label={text.serviceForm.time}
            value={value.time}
            onChange={(time) => set({ time })}
            error={checked ? errors.time : null}
            hint={window && <p className="text-muted">{text.serviceForm.window(formatClock(window.opensAt), formatClock(window.closesAt))}{service?.scheduled && value.time !== initial.time && ` ${text.serviceForm.rosterFollows}`}</p>}
          />
          {canMerge && (
            <>
              <Toggle
                label={text.serviceForm.merged}
                body={text.serviceForm.mergedBody}
                checked={merging}
                onChange={(on) => {
                  setMerging(on)
                  set({
                    mergedIntoId: on ? (value.mergedIntoId ?? (mergeTargets.length === 1 ? mergeTargets[0]!.id : null)) : null,
                    ...(on && { incomplete: false }),
                  })
                }}
              />
              {merging && (
                <Field label={text.serviceForm.mergedTarget} error={checked ? errors.merged : null}>
                  {(field) => (
                    <Select
                      {...field}
                      label={text.serviceForm.mergedTarget}
                      placeholder={text.serviceForm.mergedPick}
                      options={mergeTargets.map((item) => ({ value: item.id, label: item.name, hint: dotted(item.time) }))}
                      value={value.mergedIntoId ?? ''}
                      onChange={(mergedIntoId) => set({ mergedIntoId })}
                    />
                  )}
                </Field>
              )}
            </>
          )}
          {branch.features.mergedService && service?.mergedInto && role !== 'superadmin' && (
            <p className="rounded-2xl bg-field px-4 py-3 text-[0.95rem] leading-snug font-semibold text-muted">{text.serviceForm.mergedReadOnly(service.mergedInto.name)}</p>
          )}
          {ended && <Toggle label={text.serviceForm.incomplete} body={text.serviceForm.incompleteBody} checked={value.incomplete === true} onChange={(incomplete) => set({ incomplete })} />}
        </Section>
      </div>
      {service && role === 'superadmin' && (
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="mx-auto mt-5 flex min-h-12 items-center gap-2 rounded-full px-5 font-bold text-danger hover:bg-danger-soft sm:mx-0"
        >
          <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.serviceForm.delete}
        </button>
      )}
      {service && deleting && <DeleteService service={service} onClose={() => setDeleting(false)} />}
      {service && confirmMerge && chosenTarget && (
        <Sheet title={text.serviceForm.mergeTitle(value.name.trim() || service.name)} onClose={() => setConfirmMerge(null)}>
          <p className="mt-2 text-lg text-muted">{text.serviceForm.mergeBody(chosenTarget.name, service.present)}</p>
          <ErrorNote error={save.error} className="mt-4" />
          <div className="mt-6 grid gap-3">
            <Button disabled={save.isPending} onClick={() => submitSave(confirmMerge.leave)}>
              {save.isPending ? text.saving : text.serviceForm.mergeYes}
            </Button>
            <Dismiss onClick={() => setConfirmMerge(null)}>{text.cancel}</Dismiss>
          </div>
        </Sheet>
      )}
    </EntryForm>
  )
}

function DeleteService({ service, onClose }: { service: Service; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const leave = useLeave()
  const remove = useAction((api, id: string) => api.deleteService(id), (id) => id)
  return (
    <Sheet title={text.serviceForm.deleteTitle(service.name)} onClose={onClose}>
      <p className="mt-2 text-lg text-muted">{text.serviceForm.deleteBody(service.present, hasPoints, service.scheduled)}</p>
      <ErrorNote error={remove.error} className="mt-4" />
      <div className="mt-6 grid gap-3">
        <Button
          tone="danger"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(service.id, {
              onSuccess: () => {
                toast(text.deleted)
                leave(() => navigate('/kegiatan', { replace: true }))
              },
            })
          }
        >
          {remove.isPending ? text.deleting : text.serviceForm.delete}
        </Button>
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </div>
    </Sheet>
  )
}
