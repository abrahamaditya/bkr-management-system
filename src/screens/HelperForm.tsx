import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { changedFrom, EntryForm, FormPage, NameField, PhoneField, Section, TagField, Toggle, useBack } from '../components/form'
import { BirthField, Select, type Option } from '../components/picker'
import { branch } from '../config/current'
import type { HelperFaith, HelperInput, HelperRecord, ReportPost, ReportPosts } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useHelper, useHelperFaith, useHelpers } from '../data/roster'
import { useReportPosts } from '../data/service-report'
import { cleanNickname } from '../domain/account'
import { COOLS, KOMS, membershipsOf, NOT_YET, optionsWith, STANDINGS, TEAMS } from '../domain/helper'
import { text } from '../text/id'
import { MissingHelper } from './Helpers'

const EMPTY: HelperInput = { name: '', nickname: null, mobile: null, birthDate: null, duties: [], teams: [], active: true, standing: null }
const NO_FAITH: HelperFaith = { kom: null, baptized: null, cool: null }
const FIRST_BIRTH_DATE = '1930-01-01'
const hasTeams = branch.features.serviceSchedule
const POSTS: ReportPost[] = ['koordinator', 'wakil', 'penggerak']

export const NewHelper = () => (
  <FormPage title={text.helpers.addTitle} fallback="/pembina" wide={hasTeams}>
    <Fields initial={EMPTY} />
  </FormPage>
)

export function EditHelper() {
  const { helperId = '' } = useParams()
  const query = useHelper(helperId)
  const book = useReportPosts()
  const form = (helper: HelperRecord, faith: HelperFaith | null, teams: string[]) => (
    <FormPage title={text.helpers.editTitle} fallback={`/pembina/${helperId}`} wide={hasTeams}>
      <Fields initial={{ ...helper, teams }} helper={helper} faith={faith ?? undefined} />
    </FormPage>
  )
  return (
    <Loaded page query={query}>
      {(detail) =>
        !detail ? (
          <MissingHelper />
        ) : branch.features.serviceReport ? (
          <Loaded page query={book}>
            {(data) => {
              // Pasukan ibadah yang ia urus ikut terpilih, walaupun pasukannya baru dibuat setelah ia ditunjuk.
              const known = data.teams.map((item) => item.name)
              return form(detail.helper, detail.faith, membershipsOf(detail.helper, data).map((item) => item.team).filter((team) => detail.helper.teams.includes(team) || known.includes(team)))
            }}
          </Loaded>
        ) : (
          form(detail.helper, detail.faith, detail.helper.teams)
        )
      }
    </Loaded>
  )
}

/** PB-7: status kakak ini di setiap ibadah yang punya pasukan. changes: hanya yang berubah dari yang tersimpan. */
function useStatus(book: ReportPosts | undefined, id: string | undefined, teams: string[]) {
  const [picked, setPicked] = useState<Record<string, ReportPost | null>>({})
  const saved = (service: string) => book?.posts.find((item) => item.helperId === id && item.service === service)?.post ?? null
  const all = (book?.teams ?? []).map(({ name, service }, _, list) => ({
    service,
    label: text.helpers.postAt(list.filter((item) => item.name === name).length > 1 ? `${name}, ${service}` : name),
    member: teams.includes(name),
    post: service in picked ? picked[service]! : saved(service),
  }))
  return {
    rows: all.filter((item) => item.member),
    pick: (service: string, post: ReportPost | null) => setPicked((now) => ({ ...now, [service]: post })),
    // Keluar dari pasukannya berarti tidak lagi mengurusnya.
    changes: Object.fromEntries(all.map(({ service, member, post }) => [service, member ? post : null] as const).filter(([service, post]) => post !== saved(service))),
  }
}

/** "Kosongkan" hanya muncul kalau sudah ada isinya, jadi yang kosong tetap menampilkan hint-nya. */
const withClear = (options: Option[], filled: boolean): Option[] => (filled ? [...options, { value: '', label: text.helpers.clear }] : options)

function Pick({ label, hint, options, value, onChange }: { label: string; hint: string; options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <p className="mb-1.5 font-bold">{label}</p>
      <Select label={label} placeholder={hint} options={withClear(options, value !== '')} value={value} onChange={onChange} />
    </div>
  )
}

const OTHER = 'lain'
/** PB-8 */
function FaithSection({ value, onChange }: { value: HelperFaith; onChange: (change: Partial<HelperFaith>) => void }) {
  const copy = text.helpers
  const used = (useHelperFaith(true).data ?? []).flatMap(({ cool }) => (cool && cool !== NOT_YET ? [cool] : []))
  const [typing, setTyping] = useState(false)
  return (
    <Section title={copy.sections.faith} icon="heart" tint="purple" done={value.kom !== null && value.baptized !== null && value.cool !== null}>
      <p className="-mt-2 leading-snug text-muted">{copy.faithNote}</p>
      <Pick
        label={copy.kom}
        hint={copy.pickKom}
        options={[{ value: NOT_YET, label: copy.noKom }, ...KOMS.map((id) => ({ value: id, label: id }))]}
        value={value.kom ?? ''}
        onChange={(kom) => onChange({ kom: kom || null })}
      />
      <Pick
        label={copy.baptism}
        hint={copy.pickBaptism}
        options={[{ value: 'sudah', label: copy.baptized }, { value: 'belum', label: copy.notBaptized }]}
        value={value.baptized === null ? '' : value.baptized ? 'sudah' : 'belum'}
        onChange={(next) => onChange({ baptized: next === '' ? null : next === 'sudah' })}
      />
      <Pick
        label={copy.cool}
        hint={copy.pickCool}
        options={[{ value: NOT_YET, label: copy.noCool }, ...optionsWith(COOLS, typing || !value.cool || value.cool === NOT_YET ? used : [...used, value.cool]).map((id) => ({ value: id, label: id })), { value: OTHER, label: copy.otherCool }]}
        value={typing ? OTHER : (value.cool ?? '')}
        onChange={(next) => {
          setTyping(next === OTHER)
          onChange({ cool: next === OTHER ? null : next || null })
        }}
      />
      {typing && <NameField label={copy.coolName} placeholder={text.examples.cool} kind="hal" autoFocus value={value.cool ?? ''} onValue={(cool) => onChange({ cool: cool.trim() === '' ? null : cool })} />}
    </Section>
  )
}

function Fields({ initial, helper, faith: known = NO_FAITH }: { initial: HelperInput; helper?: HelperRecord; faith?: HelperFaith }) {
  const { today } = useData()
  const navigate = useNavigate()
  const back = useBack(`/pembina/${helper?.id}`)
  const toast = useToast()
  const everyone = useHelpers().data ?? []
  // Isian awal ditahan, supaya pengambilan data ulang tidak menimpa yang sedang diketik.
  const [before] = useState(initial)
  const [value, setValue] = useState(initial)
  const [faithBefore] = useState(known)
  const [faith, setFaith] = useState(known)
  const faithChanged = hasTeams && changedFrom(faithBefore, faith)
  const [checked, setChecked] = useState(false)
  const set = (change: Partial<HelperInput>) => setValue((current) => ({ ...current, ...change }))
  const status = useStatus(useReportPosts().data, helper?.id, value.teams)
  // Kalau statusnya gagal disimpan, percobaan berikutnya mengubah data yang sudah jadi, supaya tidak dobel.
  const made = useRef(helper?.id)
  const save = useAction(async (api, { name, nickname, mobile, birthDate, duties, teams, active, standing }: HelperInput) => {
    const input = { name, nickname: cleanNickname(nickname ?? '') || null, mobile, birthDate, duties, teams, active, standing }
    const { id } = await (made.current ? api.changeHelper(made.current, input) : api.addHelper(input))
    made.current = id
    if (Object.keys(status.changes).length > 0) await api.setHelperPosts(id, status.changes)
    if (faithChanged) await api.setHelperFaith(id, faith)
    return id
  })
  const nameError = value.name.trim() === '' ? text.helpers.nameMissing : null
  const [dateError, setDateError] = useState<string | null>(null)

  const active = <Toggle label={text.helpers.active} body={hasTeams ? text.helpers.activeBody : text.helpers.activeBodyPlain} checked={value.active} onChange={(next) => set({ active: next })} />
  return (
    <EntryForm
      unsaved={changedFrom(before, value, helper ? undefined : 'name') || dateError !== null || Object.keys(status.changes).length > 0 || faithChanged}
      invalid={nameError !== null || dateError !== null}
      saving={save.isPending}
      error={save.error}
      onCheck={() => setChecked(true)}
      onSave={(leave) =>
        save.mutate(value, {
          onSuccess: (id) => {
            toast(text.saved)
            leave(() => (helper ? back() : navigate(`/pembina/${id}`, { replace: true })))
          },
        })
      }
    >
      <div className={hasTeams ? 'grid items-start gap-5 xl:grid-cols-2 xl:grid-rows-[auto_1fr]' : ''}>
        <Section title={text.helpers.sections.bio} icon="helper" tint="green" done={value.name.trim() !== '' && value.nickname !== null && value.mobile !== null && value.birthDate !== null}>
          <NameField
            label={text.helpers.name}
            placeholder={text.examples.helper}
            must
            autoFocus={!helper && window.matchMedia?.('(pointer: fine)').matches}
            value={value.name}
            onValue={(name) => set({ name })}
            error={checked ? nameError : null}
            hint={hasTeams && <p className="text-muted">{text.helpers.nameHint}</p>}
          />
          <NameField
            label={text.helpers.nickname}
            placeholder={text.examples.helperNickname}
            maxLength={30}
            value={value.nickname ?? ''}
            onValue={(nickname) => set({ nickname: nickname || null })}
          />
          <PhoneField value={value.mobile} onValue={(mobile) => set({ mobile })} />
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
          {!hasTeams && active}
        </Section>
        {/* Pasukan hanya dipakai untuk menyusun jadwal, jadi tidak ada di Arcadia. */}
        {hasTeams && (
          <Section title={text.helpers.sections.service} icon="flag" tint="blue" className="xl:row-span-2" done={value.standing !== null && value.teams.length > 0}>
            <Pick
              label={text.helpers.standing}
              hint={text.helpers.pickStanding}
              options={STANDINGS.map((id) => ({ value: id, label: text.helpers.standings[id] }))}
              value={value.standing ?? ''}
              onChange={(next) => set({ standing: STANDINGS.find((id) => id === next) ?? null })}
            />
            <TagField
              label={text.helpers.teams}
              addLabel={text.helpers.otherTeam}
              example={text.examples.team}
              options={optionsWith(TEAMS, everyone.flatMap((item) => item.teams))}
              value={value.teams}
              onChange={(teams) => set({ teams })}
            />
            {status.rows.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {status.rows.map(({ service, label, post }) => (
                  <div key={service}>
                    <p className="mb-1.5 font-bold">{label}</p>
                    <Select
                      label={label}
                      options={[{ value: '', label: text.helpers.member }, ...POSTS.map((id) => ({ value: id, label: text.serviceReport.posts[id] }))]}
                      value={post ?? ''}
                      onChange={(next) => status.pick(service, POSTS.find((id) => id === next) ?? null)}
                    />
                  </div>
                ))}
                {status.rows.some(({ post }) => post === 'koordinator' || post === 'wakil') && <p className="leading-snug text-muted sm:col-span-2">{text.reportPosts.rights}</p>}
              </div>
            )}
            {active}
          </Section>
        )}
        {hasTeams && <FaithSection value={faith} onChange={(change) => setFaith((now) => ({ ...now, ...change }))} />}
      </div>
    </EntryForm>
  )
}
