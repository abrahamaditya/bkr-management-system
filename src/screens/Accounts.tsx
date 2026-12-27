import { ChevronRight, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { ErrorNote, Field, FormPage, NameField, SaveBar } from '../components/form'
import { Page } from '../components/Page'
import { Select, type Option } from '../components/picker'
import { Avatar, Button, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { Account, HelperRecord } from '../data/api'
import { useAction } from '../data/provider'
import { useAccounts, useHelpers } from '../data/roster'
import { useLeads, useReportPosts } from '../data/service-report'
import { likelyHelpers, type Role } from '../domain/account'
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
      <ListBar tools={tools} count={copy.count} search={copy.searchLabel} quick="status" />
      <ListCount tools={tools} count={copy.count} />
      {shown.length === 0 && <NoMatch tools={tools}>{copy.empty}</NoMatch>}
      <Group title={copy.waiting} accounts={shown.filter((item) => item.status === 'menunggu')} urgent />
      <Group title={copy.superadmin} accounts={active('superadmin')} />
      <Group title={copy.pembina} accounts={active('pembina')} />
      <Group title={copy.closed} accounts={shown.filter((item) => item.status === 'nonaktif')} />
    </>
  )
}

function Group({ title, accounts, urgent = false }: { title: (n: number) => string; accounts: Account[]; urgent?: boolean }) {
  if (accounts.length === 0) return null
  return (
    <section aria-label={title(accounts.length)} className={`mt-6 ${urgent ? 'rounded-3xl bg-warn-soft p-3' : ''}`}>
      <h2 className={`mb-2 text-xl ${urgent ? 'px-1 text-warn' : ''}`}>{title(accounts.length)}</h2>
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((account) => (
          <li key={account.id} className="card">
            <Link to={`/akun/${account.id}`} className="flex items-center gap-3 p-3">
              <Avatar id={account.id} name={account.fullName} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-lg leading-tight font-extrabold">{account.fullName}</span>
                <span className="block text-muted">
                  {account.me
                    ? copy.mine
                    : account.status === 'menunggu'
                      ? copy.asked(formatMediumDate(jakartaDate(new Date(account.requestedAt))))
                      : text.account.kak(account.nickname)}
                </span>
              </span>
              <ChevronRight size={22} strokeWidth={3} aria-hidden="true" className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AccountDetail() {
  const { accountId } = useParams()
  const accounts = useAccounts()
  const helpers = useHelpers()
  return (
    <Loaded query={accounts}>
      {(all) => {
        const account = all.find((item) => item.id === accountId)
        if (!account)
          return (
            <div className="px-6 pt-20 text-center">
              <h1 className="text-2xl">{copy.notFound}</h1>
              <Link to="/akun" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
            </div>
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
    <section aria-label={copy.bio} className="card px-5 py-2">
      <dl className="divide-y-2 divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-6 py-2.5">
            <dt className="shrink-0 font-semibold text-muted">{label}</dt>
            <dd className="ml-auto max-w-full text-right font-extrabold break-words">{value}</dd>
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
  const posts = leads.map(({ post, service }) => text.reportPosts.postIn(text.serviceReport.signerPosts[post], service)).join(', ')
  return (
    <p className="mt-3 flex items-start gap-2 rounded-2xl bg-primary-soft px-3 py-2.5 leading-snug font-bold text-primary">
      <ShieldCheck size={20} strokeWidth={2.6} aria-hidden="true" className="mt-px shrink-0" />
      {copy.leads(posts)}
    </p>
  )
}

const NEW = 'baru'
function firstChoice(account: Account, likely: ReturnType<typeof likelyHelpers<HelperRecord>>) {
  if (account.status === 'aktif') return account.helperId ?? ''
  if (likely.length === 0) return NEW
  // Kalau tidak yakin, superadmin yang memilih. Salah orang berarti salah jadwal.
  return likely[0]!.sure && !likely[1]?.sure ? likely[0]!.helper.id : ''
}

function Settings({ account, free, names }: { account: Account; free: HelperRecord[]; names: string[] }) {
  const pending = account.status === 'menunggu'
  const navigate = useNavigate()
  const toast = useToast()
  const likely = likelyHelpers(account, free)
  const [role, setRole] = useState<Role>(account.role)
  const [helper, setHelper] = useState(() => firstChoice(account, likely))
  const [helperName, setHelperName] = useState(() => (names.includes(account.nickname.toLowerCase()) ? account.fullName : account.nickname))
  const [checked, setChecked] = useState(false)
  const save = useAction((api, helperId: string | null) =>
    pending ? api.approveAccount(account.id, role, helperId, helperId ? null : helperName.trim()) : api.changeAccount(account.id, role, helperId),
  )
  const helperError = pending && helper === '' ? copy.helperMissing : null
  const nameError = pending && helper === NEW && helperName.trim() === '' ? copy.helperNameMissing : null
  const unchanged = !pending && role === account.role && helper === (account.helperId ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    setChecked(true)
    if (helperError || nameError || save.isPending) return
    save.mutate(helper === NEW || helper === '' ? null : helper, {
      onSuccess: () => {
        toast(pending ? copy.approved(account.nickname) : text.saved)
        navigate('/akun', { replace: true })
      },
    })
  }

  const others = free.filter((item) => !likely.some((match) => match.helper.id === item.id))
  const option = (group: string) => (item: HelperRecord): Option => ({ value: item.id, label: item.name, group, hint: item.active ? undefined : text.helpers.inactive })
  const options: Option[] = [
    pending ? { value: NEW, label: copy.newHelper } : { value: '', label: copy.noHelper },
    ...likely.map((match) => option(copy.likely)(match.helper)),
    ...others.map(option(copy.others)),
  ]
  return (
    <form noValidate onSubmit={submit}>
      <div className="card mt-4 space-y-6 p-5">
        <fieldset disabled={account.me}>
          <legend className="mb-2 font-bold">{copy.role}</legend>
          <div className="grid gap-2.5">
            {ROLES.map((item) => (
              <label
                key={item}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-line px-4 py-3 has-checked:border-primary has-checked:bg-primary-soft has-disabled:cursor-not-allowed"
              >
                <input type="radio" name="peran" value={item} checked={role === item} onChange={() => setRole(item)} className="size-5 shrink-0 accent-primary" />
                <span>
                  <span className="block text-lg leading-tight font-extrabold">{text.account.roles[item]}</span>
                  <span className="block leading-snug text-muted">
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
            pending && likely.length > 0 && (helper === NEW || helper === '') ? (
              <p className="font-semibold text-warn">{copy.similar(likely.map((match) => match.helper.name).join(', '))}</p>
            ) : (
              branch.features.serviceSchedule && helper !== '' && <p className="text-muted">{copy.helperBody}</p>
            )
          }
        >
          {(props) => <Select {...props} label={copy.helper} placeholder={copy.pickHelper} options={options} value={helper} onChange={setHelper} />}
        </Field>
        {pending && helper === NEW && (
          <NameField
            label={copy.helperName}
            value={helperName}
            onValue={setHelperName}
            error={checked ? nameError : null}
            hint={branch.features.serviceSchedule && <p className="text-muted">{text.helpers.nameHint}</p>}
          />
        )}
      </div>
      {!account.me && <Close account={account} />}
      <SaveBar>
        <ErrorNote error={save.error} className="mb-3" />
        {checked && (helperError ?? nameError) && <p className="mb-2 text-center font-bold text-danger">{helperError ?? nameError}</p>}
        <Button type="submit" tone={pending ? 'success' : 'primary'} disabled={save.isPending || unchanged} className="w-full">
          {pending ? (save.isPending ? copy.approving : copy.approve) : save.isPending ? text.saving : text.save}
        </Button>
      </SaveBar>
    </form>
  )
}

function Close({ account }: { account: Account }) {
  const pending = account.status === 'menunggu'
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const close = useAction((api, id: string) => api.setAccountOpen(id, false))
  const hide = () => {
    setAsking(false)
    close.reset()
  }
  const label = pending ? copy.reject : copy.close
  return (
    <div className="mt-4 flex justify-center">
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
                    navigate('/akun', { replace: true })
                  },
                })
              }
            >
              {label}
            </Button>
            <Button tone="plain" onClick={hide}>{text.cancel}</Button>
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
