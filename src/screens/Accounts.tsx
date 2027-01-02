import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { CalledName, Searched } from '../components/Highlight'
import { EntryForm, ErrorNote, Field, FormPage, NameField, useLeave } from '../components/form'
import { Blank } from '../components/Frame'
import { Page } from '../components/Page'
import { Select, type Option } from '../components/picker'
import { LinkRow, Rows } from '../components/rows'
import { Avatar, Button, Dismiss, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { Account, HelperRecord, HelperSyncField } from '../data/api'
import { useAction } from '../data/provider'
import { useAccounts, useHelpers } from '../data/roster'
import { useLeads, useReportPosts } from '../data/service-report'
import { likelyHelpers, type Role } from '../domain/account'
import { calledAs } from '../domain/helper'
import { ACCOUNT_FIELDS, ACCOUNT_SORTS, type NamedAccount } from '../domain/lists'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { text } from '../text/id'

const copy = text.accounts
const ROLES: Role[] = ['pembina', 'superadmin']

export function Accounts() {
  // Ditunggu supaya akun koordinator tidak berpindah kelompok waktu daftarnya sudah tampil.
  const waiting = useReportPosts().isLoading
  return (
    <Page title={copy.title}>
      <Loaded query={useAccounts()}>{(all) => !waiting && <List accounts={all} />}</Loaded>
    </Page>
  )
}

const matchesName = (account: NamedAccount, query: string) => `${account.fullName} ${account.nickname}`.toLowerCase().includes(query.toLowerCase())

function List({ accounts }: { accounts: Account[] }) {
  const leads = useLeads()
  const named = useMemo(
    () => accounts.map((account): NamedAccount => ({ ...account, name: account.fullName, role: leads(account.helperId).length > 0 ? 'superadmin' : account.role })),
    [accounts, leads],
  )
  const tools = useList(named, { fields: ACCOUNT_FIELDS, sorts: ACCOUNT_SORTS, match: matchesName })
  const { shown } = tools
  const active = (role: Role) => shown.filter((item) => item.status === 'aktif' && item.role === role)
  return (
    <>
      <ListBar tools={tools} count={copy.count} search={copy.searchLabel} />
      <ListCount tools={tools} count={copy.count} />
      {shown.length === 0 && <NoMatch tools={tools}>{copy.empty}</NoMatch>}
      <Searched query={tools.search}>
      <Group title={copy.waiting} accounts={shown.filter((item) => item.status === 'menunggu')} urgent />
      <Group title={copy.superadmin} accounts={active('superadmin')} />
      <Group title={copy.pembina} accounts={active('pembina')} />
      <Group title={copy.closed} accounts={shown.filter((item) => item.status === 'nonaktif')} />
      </Searched>
    </>
  )
}

function Group({ title, accounts, urgent = false }: { title: (n: number) => string; accounts: Account[]; urgent?: boolean }) {
  if (accounts.length === 0) return null
  return (
    <section aria-label={title(accounts.length)} className="mt-10 first-of-type:mt-3">
      <h2 className={`mb-3 text-lg leading-tight ${urgent ? 'text-warn' : ''}`}>{title(accounts.length)}</h2>
      <Rows>
        {accounts.map((account) => (
          <LinkRow key={account.id} to={`/akun/${account.id}`} lead={<Avatar id={account.id} name={account.fullName} size={44} />} title={account.fullName}>
            {account.me
              ? copy.mine
              : account.status === 'menunggu'
                ? copy.asked(formatMediumDate(jakartaDate(new Date(account.requestedAt))))
                : <CalledName>{account.nickname}</CalledName>}
          </LinkRow>
        ))}
      </Rows>
    </section>
  )
}

export function AccountDetail() {
  const { accountId } = useParams()
  const accounts = useAccounts()
  const helpers = useHelpers()
  return (
    <Loaded page query={accounts}>
      {(all) => {
        const account = all.find((item) => (accountId === 'saya' ? item.me : item.id === accountId))
        if (!account)
          return (
            <Blank>
              <h1 className="text-2xl leading-tight">{copy.notFound}</h1>
              <Link to="/akun" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
            </Blank>
          )
        const taken = new Set(all.filter((item) => item.id !== account.id).map((item) => item.helperId))
        return (
          <FormPage title={account.fullName} fallback="/akun">
            <Bio account={account} />
            {account.status === 'nonaktif' ? (
              <Reopen account={account} />
            ) : (
              <Loaded query={helpers}>
                {(list) => {
                  const free = list.filter((helper) => !taken.has(helper.id))
                  // Isiannya dimulai lagi kalau statusnya berubah, misalnya setelah disetujui superadmin lain.
                  return <Settings key={account.status} account={account} free={free} names={list.map((helper) => helper.name.toLowerCase())} />
                }}
              </Loaded>
            )}
          </FormPage>
        )
      }}
    </Loaded>
  )
}

function Bio({ account }: { account: Account }) {
  const rows = [
    [text.onboarding.nickname.label, text.account.kak(account.nickname)],
    [text.onboarding.birthDate.label, formatMediumDate(account.birthDate)],
    [text.onboarding.address.label, account.address],
    [copy.email, account.email],
  ]
  return (
    <section aria-label={copy.bio} className="card px-4 py-1 sm:px-5">
      <dl className="divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-6 py-2.5">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="ml-auto max-w-full text-right font-bold break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** LI-9: superadmin dari jabatannya, walaupun peran akunnya Kakak Pembina. */
function LeadNote({ helperId }: { helperId: string }) {
  const leads = useLeads()(helperId)
  if (leads.length === 0) return null
  const posts = leads.map(({ post, service }) => text.reportPosts.postIn(text.serviceReport.posts[post], service)).join(', ')
  return (
    <p className="mt-2 flex items-start gap-2 leading-snug font-bold text-primary">
      <ShieldCheck size={20} strokeWidth={2.6} aria-hidden="true" className="mt-px shrink-0" />
      {copy.leads(posts)}
    </p>
  )
}

const NEW = 'baru'
interface SyncDiff {
  key: HelperSyncField
  label: string
  from: string | null
  to: string
  empty: boolean
}
const cleanVal = (value: string | null | undefined) => (value ?? '').trim()
function helperDiffs(account: Account, target: HelperRecord | undefined): SyncDiff[] {
  if (!target) return []
  const items: SyncDiff[] = []
  if (cleanVal(target.name).toLowerCase() !== cleanVal(account.fullName).toLowerCase()) {
    items.push({ key: 'name', label: copy.syncFields.name, from: target.name, to: account.fullName, empty: false })
  }
  const helperNick = cleanVal(target.nickname)
  if (helperNick.toLowerCase() !== cleanVal(account.nickname).toLowerCase()) {
    items.push({
      key: 'nickname',
      label: copy.syncFields.nickname,
      from: helperNick ? text.account.kak(helperNick) : null,
      to: text.account.kak(account.nickname),
      empty: !helperNick,
    })
  }
  const helperBirth = target.birthDate ?? ''
  if (helperBirth !== account.birthDate) {
    items.push({
      key: 'birth_date',
      label: copy.syncFields.birth_date,
      from: helperBirth ? formatMediumDate(helperBirth) : null,
      to: formatMediumDate(account.birthDate),
      empty: !helperBirth,
    })
  }
  return items
}
const defaultAccepted = (diffs: SyncDiff[]): HelperSyncField[] => diffs.filter((item) => item.empty).map((item) => item.key)

function firstChoice(account: Account, likely: ReturnType<typeof likelyHelpers<HelperRecord>>) {
  if (account.status === 'aktif' && account.helperId) return account.helperId
  if (likely.length === 0) return account.status === 'aktif' ? '' : NEW
  // Kalau yakin tunggal, langsung dipilih supaya Super Admin tinggal menekan Simpan.
  if (likely[0]!.sure && !likely[1]?.sure) return likely[0]!.helper.id
  return ''
}

function Settings({ account, free, names }: { account: Account; free: HelperRecord[]; names: string[] }) {
  const pending = account.status === 'menunggu'
  const navigate = useNavigate()
  const toast = useToast()
  const likely = likelyHelpers(account, free)
  const [role, setRole] = useState<Role>(account.role)
  const [firstHelper] = useState(() => firstChoice(account, likely))
  const [helper, setHelper] = useState(firstHelper)
  const [firstName] = useState(() => (names.includes(account.nickname.toLowerCase()) ? account.fullName : account.nickname))
  const [helperName, setHelperName] = useState(firstName)
  const [checked, setChecked] = useState(false)
  const selectedHelper = helper !== '' && helper !== NEW ? free.find((item) => item.id === helper) : undefined
  const diffs = helperDiffs(account, selectedHelper)
  const [accepted, setAccepted] = useState<HelperSyncField[]>(() => defaultAccepted(helperDiffs(account, free.find((item) => item.id === firstHelper))))
  const changeHelper = (next: string) => {
    setHelper(next)
    const nextTarget = next !== '' && next !== NEW ? free.find((item) => item.id === next) : undefined
    setAccepted(defaultAccepted(helperDiffs(account, nextTarget)))
  }
  const toggleField = (key: HelperSyncField) =>
    setAccepted((now) => (now.includes(key) ? now.filter((item) => item !== key) : [...now, key]))

  const save = useAction((api, helperId: string | null) => {
    const apply = helperId ? accepted : null
    return pending
      ? api.approveAccount(account.id, role, helperId, helperId ? null : helperName.trim(), apply)
      : api.changeAccount(account.id, role, helperId, helper === NEW ? helperName.trim() : null, apply)
  })
  const helperError = pending && helper === '' ? copy.helperMissing : null
  const nameError = helper === NEW && helperName.trim() === '' ? copy.helperNameMissing : null
  const savedHelper = account.helperId ?? ''
  const hasSyncUpdate = Boolean(selectedHelper && accepted.length > 0)
  const unchanged = !pending && role === account.role && helper !== NEW && helper === savedHelper && !hasSyncUpdate

  const others = free.filter((item) => !likely.some((match) => match.helper.id === item.id))
  const option = (group: string) => (item: HelperRecord): Option => ({ value: item.id, label: item.name, called: calledAs(item), group, hint: item.active ? undefined : text.helpers.inactive })
  const options: Option[] = [
    ...(pending ? [{ value: NEW, label: copy.newHelper }] : [{ value: '', label: copy.noHelper }, { value: NEW, label: copy.newHelper }]),
    ...likely.map((match) => option(copy.likely)(match.helper)),
    ...others.map(option(copy.others)),
  ]
  return (
    <EntryForm
      unsaved={role !== account.role || helper !== savedHelper || (helper === NEW && helperName !== firstName) || hasSyncUpdate}
      invalid={Boolean(helperError ?? nameError)}
      saving={save.isPending}
      unchanged={unchanged}
      error={save.error}
      tone={pending ? 'success' : 'primary'}
      label={pending ? copy.approve : text.save}
      savingLabel={pending ? copy.approving : text.saving}
      onCheck={() => setChecked(true)}
      onSave={(leave) =>
        save.mutate(helper === NEW || helper === '' ? null : helper, {
          onSuccess: () => {
            toast(pending ? copy.approved(account.nickname) : text.saved)
            leave(() => navigate('/akun', { replace: true }))
          },
        })
      }
    >
      <div className="card mt-4 space-y-5 p-5 sm:p-6">
        <fieldset disabled={account.me}>
          <legend className="mb-1 font-bold">{copy.role}</legend>
          <div className="divide-y divide-line">
            {ROLES.map((item) => (
              <label
                key={item}
                className="flex min-h-14 cursor-pointer items-center gap-3 py-2.5 has-disabled:cursor-not-allowed"
              >
                <input type="radio" name="peran" value={item} checked={role === item} onChange={() => setRole(item)} className="size-6 shrink-0 accent-primary" />
                <span>
                  <span className="block row-title">{text.account.roles[item]}</span>
                  <span className="block text-[0.95rem] leading-snug text-muted">
                    {copy.roleBody[item === 'superadmin' && branch.features.serviceSchedule ? 'superadminRoster' : item]}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {account.me && (
            <p className="mt-2 flex items-center gap-2 text-muted">
              <LockKeyhole size={18} strokeWidth={2.8} aria-hidden="true" className="shrink-0" />
              {copy.ownRole}
            </p>
          )}
          {role === 'pembina' && <LeadNote helperId={helper} />}
        </fieldset>
        <Field
          label={copy.helper}
          error={checked ? helperError : null}
          hint={
            !account.helperId && likely.length > 0 && (helper === NEW || helper === '') ? (
              <p className="font-semibold text-warn">{copy.similar(likely.map((match) => match.helper.name).join(', '))}</p>
            ) : (
              branch.features.serviceSchedule && helper !== '' && <p className="text-muted">{copy.helperBody}</p>
            )
          }
        >
          {(props) => <Select {...props} label={copy.helper} placeholder={copy.pickHelper} options={options} value={helper} onChange={changeHelper} />}
        </Field>
        {diffs.length > 0 && (
          <fieldset className="rounded-2xl border-2 border-line bg-tile p-4">
            <legend className="px-1 font-bold">{copy.syncTitle}</legend>
            <p className="mb-3 text-[0.95rem] leading-snug text-muted">{copy.syncBody}</p>
            <div className="divide-y divide-line">
              {diffs.map((item) => {
                const on = accepted.includes(item.key)
                return (
                  <label key={item.key} className="flex cursor-pointer items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                    <input type="checkbox" checked={on} onChange={() => toggleField(item.key)} className="checkbox mt-0.5" />
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block font-bold">{item.label}</span>
                      <span className="mt-0.5 block text-[0.95rem]">
                        <span className={on ? 'text-muted line-through' : 'font-semibold text-ink'}>
                          {item.from ?? copy.syncEmpty}
                        </span>
                        <span aria-hidden="true" className="mx-2 text-muted">→</span>
                        <span className={on ? 'font-bold text-primary' : 'text-muted'}>{item.to}</span>
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-muted">{copy.syncNote}</p>
          </fieldset>
        )}
        {helper === NEW && (
          <NameField
            label={copy.helperName}
            placeholder={text.examples.helper}
            value={helperName}
            onValue={setHelperName}
            error={checked ? nameError : null}
            hint={branch.features.serviceSchedule && <p className="text-muted">{text.helpers.nameHint}</p>}
          />
        )}
      </div>
      {!account.me && <Close account={account} />}
    </EntryForm>
  )
}

function Close({ account }: { account: Account }) {
  const pending = account.status === 'menunggu'
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const leave = useLeave()
  const close = useAction((api, id: string) => api.setAccountOpen(id, false))
  const hide = () => {
    setAsking(false)
    close.reset()
  }
  const label = pending ? copy.reject : copy.close
  return (
    <div className="mt-4 flex justify-center sm:justify-start">
      <button type="button" onClick={() => setAsking(true)} className="min-h-12 rounded-full px-5 font-bold text-danger hover:bg-danger-soft">{label}</button>
      {asking && (
        <Sheet title={(pending ? copy.rejectTitle : copy.closeTitle)(account.fullName)} onClose={hide}>
          <p className="mt-2 text-lg text-muted">{pending ? copy.rejectBody : copy.closeBody}</p>
          <ErrorNote error={close.error} className="mt-4" />
          <div className="mt-6 grid gap-3">
            <Button
              tone="danger"
              disabled={close.isPending}
              onClick={() =>
                close.mutate(account.id, {
                  onSuccess: () => {
                    toast(pending ? copy.rejected : copy.closedDone)
                    leave(() => navigate('/akun', { replace: true }))
                  },
                })
              }
            >
              {label}
            </Button>
            <Dismiss onClick={hide}>{text.cancel}</Dismiss>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function Reopen({ account }: { account: Account }): ReactNode {
  const toast = useToast()
  const open = useAction((api, id: string) => api.setAccountOpen(id, true))
  return (
    <div className="mt-5">
      <p className="px-1 text-lg">{account.approved ? copy.openBody : copy.openPendingBody}</p>
      {account.approved && account.helperId && <LeadNote helperId={account.helperId} />}
      <ErrorNote error={open.error} className="mt-4" />
      <Button className="mt-4 w-full" disabled={open.isPending} onClick={() => open.mutate(account.id, { onSuccess: () => toast(copy.opened) })}>
        {copy.open}
      </Button>
    </div>
  )
}
