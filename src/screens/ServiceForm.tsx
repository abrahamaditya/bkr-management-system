import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, FormPage, NameField, SaveBar } from '../components/form'
import { DateField, TimeField } from '../components/picker'
import { Button, Chip, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { Service, ServiceInput } from '../data/api'
import { useAttendance } from '../data/attendance'
import { useAction, useData } from '../data/provider'
import { attendanceWindow } from '../domain/attendance'
import { attendanceCategory } from '../domain/points'
import { SERVICE_PRESETS } from '../domain/service'
import { formatClock } from '../domain/time'
import { categoryText, text } from '../text/id'

const PRESETS = SERVICE_PRESETS[branch.id]
const hasPoints = branch.features.points

export function NewService() {
  const { today } = useData()
  return (
    <FormPage title={text.serviceForm.addTitle} fallback="/kegiatan">
      <ServiceFields initial={{ name: '', date: today, time: '' }} />
    </FormPage>
  )
}

export function EditService() {
  const { serviceId = '' } = useParams()
  const query = useAttendance(serviceId)
  return (
    <FormPage title={text.serviceForm.editTitle} fallback="/kegiatan">
      <Loaded query={query}>
        {(data) => {
          if (!data) return <p className="py-10 text-center text-lg font-bold text-muted">{text.errors.sudah_tidak_ada}</p>
          const { service } = data
          return service.locked ? (
            <p className="rounded-2xl bg-warn-soft px-4 py-3 text-lg font-bold text-warn">{text.serviceForm.lockedBody(service.scope)}</p>
          ) : (
            <ServiceFields initial={{ name: service.name, date: service.date, time: service.time }} service={service} />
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
  const [other, setOther] = useState(initial.name !== '' && !PRESETS.some((preset) => preset.name === initial.name))
  const [checked, setChecked] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const set = (change: Partial<ServiceInput>) => setValue((current) => ({ ...current, ...change }))

  const save = useAction((api, input: ServiceInput) => (service ? api.changeService(service.id, input) : api.addService(input)))
  const errors = {
    name: value.name.trim() === '' ? (other ? text.serviceForm.otherMissing : text.serviceForm.nameMissing) : null,
    date: value.date === '' ? text.serviceForm.dateMissing : null,
    time: value.time === '' ? text.serviceForm.timeMissing : null,
  }
  const window = value.date && value.time ? attendanceWindow(value) : null
  // PO-4
  const from = attendanceCategory(initial.name)
  const to = attendanceCategory(value.name)
  const moves = hasPoints && service && service.present > 0 && from !== to && value.name.trim() !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (errors.name || errors.date || errors.time || save.isPending) return
    save.mutate(
      { ...value, name: value.name.trim() },
      {
        onSuccess: ({ scope }) => {
          toast(text.saved)
          setScope(scope)
          navigate('/kegiatan', { replace: true })
        },
      },
    )
  }

  return (
    <form noValidate onSubmit={submit}>
      <div className="card space-y-5 p-5">
        <div role="group" aria-label={text.serviceForm.name}>
          <p className="mb-1.5 font-bold">{text.serviceForm.name}</p>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((preset) => (
              <Chip
                key={preset.name}
                wrap
                active={!other && value.name === preset.name}
                onClick={() => {
                  setOther(false)
                  // KG-3: jam terisi otomatis dan masih bisa diubah.
                  set(preset.time ? { name: preset.name, time: preset.time } : { name: preset.name })
                }}
              >
                {preset.name}
              </Chip>
            ))}
            <Chip
              wrap
              active={other}
              onClick={() => {
                if (!other) set({ name: '' })
                setOther(true)
              }}
            >
              {text.serviceForm.other}
            </Chip>
          </div>
          {checked && errors.name && !other && <p className="mt-1.5 font-bold text-danger">{errors.name}</p>}
        </div>
        {other && (
          <NameField
            label={text.serviceForm.otherLabel}
            kind="hal"
            autoFocus={value.name === ''}
            value={value.name}
            onValue={(name) => set({ name })}
            error={checked ? errors.name : null}
          />
        )}
        {moves && (
          <p className="rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.serviceForm.moves(service.present, categoryText[to])}</p>
        )}
        <DateField
          label={text.serviceForm.date}
          value={value.date}
          onChange={(date) => set({ date })}
          error={checked ? errors.date : null}
          hint={hasPoints && !service && <p className="text-muted">{text.serviceForm.period(currentScope)}</p>}
        />
        <TimeField
          label={text.serviceForm.time}
          value={value.time}
          onChange={(time) => set({ time })}
          error={checked ? errors.time : null}
          hint={window && <p className="text-muted">{text.serviceForm.window(formatClock(window.opensAt), formatClock(window.closesAt))}</p>}
        />
      </div>
      {service && role === 'superadmin' && (
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="mx-auto mt-5 flex min-h-12 items-center gap-2 rounded-full px-5 font-bold text-danger hover:bg-danger-soft"
        >
          <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
          {text.serviceForm.delete}
        </button>
      )}
      <SaveBar>
        <ErrorNote error={save.error} className="mb-3" />
        <Button type="submit" disabled={save.isPending} className="w-full">
          {save.isPending ? text.saving : text.save}
        </Button>
      </SaveBar>
      {service && deleting && <DeleteService service={service} onClose={() => setDeleting(false)} />}
    </form>
  )
}

function DeleteService({ service, onClose }: { service: Service; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const remove = useAction((api, id: string) => api.deleteService(id), (id) => id)
  return (
    <Sheet title={text.serviceForm.deleteTitle(service.name)} onClose={onClose}>
      <p className="mt-2 text-lg text-muted">{text.serviceForm.deleteBody(service.present, hasPoints)}</p>
      <ErrorNote error={remove.error} className="mt-4" />
      <div className="mt-6 grid gap-3">
        <Button
          tone="danger"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(service.id, {
              onSuccess: () => {
                toast(text.deleted)
                navigate('/kegiatan', { replace: true })
              },
            })
          }
        >
          {remove.isPending ? text.deleting : text.serviceForm.delete}
        </Button>
        <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
      </div>
    </Sheet>
  )
}
