import { Cake, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio, Scenery } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { Duties } from '../components/Duties'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { BackButton, ErrorNote } from '../components/form'
import { Page } from '../components/Page'
import { AddLink, Avatar, Button, keyStyle, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { HelperDetail, HelperRecord } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useHelper, useHelpers } from '../data/roster'
import { useReportPosts } from '../data/service-report'
import { birthdaysThisMonth } from '../domain/helper'
import { matchesSearch } from '../domain/kid'
import { HELPER_SORTS, helperFields } from '../domain/lists'
import { whatsappNumber } from '../domain/report'
import { formatLongDate, formatMediumDate } from '../domain/time'
import { text } from '../text/id'

/** Pasukan dan tugas hanya dipakai untuk menyusun jadwal, jadi tidak ada di Arcadia. */
const hasRoster = branch.features.serviceSchedule
const NO_HELPERS: HelperRecord[] = []

export function Helpers() {
  const { today } = useData()
  const { role } = useSession()
  const query = useHelpers()
  const all = query.data ?? NO_HELPERS
  const birthdays = birthdaysThisMonth(all, today)
  const fields = useMemo(() => helperFields(all, hasRoster), [all])
  const tools = useList(all, { fields, sorts: HELPER_SORTS, match: matchesSearch })
  return (
    <Page title={text.helpers.title} actions={role === 'superadmin' && <AddLink to="/pembina/baru" label={text.helpers.add} />}>
      <Loaded query={query}>
        {() =>
          all.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center">
              <KidTrio className="w-52" />
              <h2 className="mt-4 text-2xl">{text.helpers.none}</h2>
            </div>
          ) : (
            <>
              <ListBar tools={tools} count={text.helpers.count} search={text.helpers.searchLabel} quick={hasRoster ? 'pasukan' : 'status'} />
              {birthdays.length > 0 && (
                <section aria-label={text.helpers.birthdays(text.months[Number(today.slice(5, 7)) - 1]!)} className="mt-4 flex gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-warn">
                  <Cake size={24} strokeWidth={2.6} aria-hidden="true" className="shrink-0" />
                  <div>
                    <h2 className="text-lg leading-tight">{text.helpers.birthdays(text.months[Number(today.slice(5, 7)) - 1]!)}</h2>
                    <ul>
                      {birthdays.map((helper) => (
                        <li key={helper.id} className="font-bold">{text.helpers.birthday(helper.name, Number(helper.birthDate!.slice(8)))}</li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
              <ListCount tools={tools} count={text.helpers.count} />
              {tools.shown.length === 0 && <NoMatch tools={tools}>{text.helpers.empty}</NoMatch>}
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {tools.shown.map((helper) => (
                  <Row key={helper.id} helper={helper} />
                ))}
              </ul>
            </>
          )
        }
      </Loaded>
    </Page>
  )
}

function Row({ helper }: { helper: HelperRecord }) {
  const number = whatsappNumber(helper.mobile)
  return (
    <li className="card flex items-center gap-2 p-3">
      <Link to={`/pembina/${helper.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar id={helper.id} name={helper.name} />
        <span className="min-w-0">
          <span className="line-clamp-2 text-lg leading-tight font-extrabold">{helper.name}</span>
          {hasRoster && (
            <span className="line-clamp-2 leading-snug text-muted">{helper.duties.length > 0 ? helper.duties.join(', ') : text.helpers.noDuties}</span>
          )}
          {!helper.active && <span className="mt-1 inline-block rounded-full bg-line px-2.5 text-sm font-bold text-muted">{text.helpers.inactive}</span>}
        </span>
      </Link>
      {number && <Chat number={number} name={helper.name} />}
    </li>
  )
}

const Chat = ({ number, name }: { number: string; name: string }) => (
  <a
    href={`https://wa.me/${number}`}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={text.followUp.chatFor(name)}
    className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
  >
    <MessageCircle size={24} strokeWidth={2.6} aria-hidden="true" />
  </a>
)

export const MissingHelper = () => (
  <div className="px-6 pt-20 text-center">
    <h1 className="text-2xl">{text.helpers.notFound}</h1>
    <Link to="/pembina" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
  </div>
)

export function HelperProfile() {
  const { helperId = '' } = useParams()
  return <Loaded query={useHelper(helperId)}>{(detail) => (detail ? <Profile detail={detail} /> : <MissingHelper />)}</Loaded>
}

function Profile({ detail: { helper, upcoming, leaves } }: { detail: HelperDetail }) {
  const { role } = useSession()
  const number = whatsappNumber(helper.mobile)
  const posts = useReportPosts().data?.posts.filter((item) => item.helperId === helper.id) ?? []
  const rows: [string, string | null][] = [
    [text.profile.mobile, helper.mobile],
    [text.profile.birthDate, helper.birthDate && formatMediumDate(helper.birthDate)],
  ]
  return (
    <div>
      <header className="relative overflow-hidden bg-sky px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-24 lg:px-8 lg:pt-6 lg:pb-28">
        <Scenery kids={false} className="absolute inset-x-0 -bottom-6 h-36 w-full lg:h-48" />
        <div className="relative mx-auto flex max-w-3xl items-center justify-between">
          <BackButton fallback="/pembina" className="hover:bg-surface/40!" />
          {role === 'superadmin' && (
            <Link to={`/pembina/${helper.id}/ubah`} className="key text-base" style={keyStyle('plain')}>
              <Pencil size={18} strokeWidth={3} aria-hidden="true" />
              {text.edit}
            </Link>
          )}
        </div>
      </header>
      <div className="relative mx-auto -mt-14 max-w-3xl px-4 lg:px-8">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full border-[6px] border-canvas"><Avatar id={helper.id} name={helper.name} size={112} /></span>
          <h1 className="mt-1 text-3xl leading-tight">{helper.name}</h1>
          {hasRoster && <p className="text-lg font-bold text-muted">{helper.teams.join(', ') || text.helpers.noTeam}</p>}
          {!helper.active && <p className="mt-1 rounded-full bg-line px-4 py-1 font-bold text-muted">{text.helpers.inactive}</p>}
          {number && (
            <a href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer" aria-label={text.followUp.chatFor(helper.name)} className="key mt-4" style={keyStyle('success')}>
              <MessageCircle size={20} strokeWidth={2.6} aria-hidden="true" />
              {text.followUp.chat}
            </a>
          )}
        </div>
        <div className="mt-6 grid gap-4">
          {hasRoster && (
            <section aria-label={text.helpers.upcoming} className="card p-5">
              <h2 className="text-xl">{text.helpers.upcoming}</h2>
              {upcoming.length === 0 ? (
                <p className="mt-1 text-muted">{text.helpers.noUpcoming}</p>
              ) : (
                <ol className="mt-2 grid gap-4">
                  {[...new Set(upcoming.map((item) => item.day))].map((day) => (
                    <li key={day}>
                      <h3 className="mb-1.5 leading-tight font-bold text-muted">{formatLongDate(day)}</h3>
                      <Duties tasks={upcoming.filter((item) => item.day === day).map((item) => ({ ...item, name: item.task }))} heading="h4" />
                    </li>
                  ))}
                </ol>
              )}
              {leaves.length > 0 && (
                <p className="mt-3 rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn">
                  {text.helpers.leaves}: {leaves.map(formatMediumDate).join(', ')}
                </p>
              )}
            </section>
          )}
          {hasRoster && (
            <section aria-label={text.helpers.dutiesTitle} className="card p-5">
              <h2 className="text-xl">{text.helpers.dutiesTitle}</h2>
              {helper.duties.length === 0 ? (
                <p className="mt-1 font-bold text-warn">{text.profile.missing}</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {helper.duties.map((duty) => (
                    <li key={duty} className="rounded-full bg-primary-soft px-4 py-1.5 font-bold text-primary">{duty}</li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {posts.length > 0 && (
            <section aria-label={text.reportPosts.profile} className="card p-5">
              <h2 className="text-xl">{text.reportPosts.profile}</h2>
              <ul className="mt-1 divide-y-2 divide-line">
                {posts.map(({ service, post }) => <li key={service} className="py-2.5 font-extrabold">{text.reportPosts.postIn(text.serviceReport.posts[post], service)}</li>)}
              </ul>
            </section>
          )}
          <section aria-label={text.helpers.bio} className="card p-5">
            <h2 className="text-xl">{text.helpers.bio}</h2>
            <dl className="mt-1 divide-y-2 divide-line">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2.5">
                  <dt className="font-semibold text-muted">{label}</dt>
                  <dd className={`text-right font-extrabold ${value ? '' : 'text-warn'}`}>{value ?? text.profile.missing}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        {role === 'superadmin' && <DeleteHelper helper={helper} />}
      </div>
    </div>
  )
}

function DeleteHelper({ helper }: { helper: HelperRecord }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const remove = useAction((api, id: string) => api.deleteHelper(id), (id) => id)
  return (
    <div className="mt-6 flex justify-center">
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 items-center gap-2 rounded-full px-5 font-bold text-danger hover:bg-danger-soft">
        <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
        {text.helpers.delete}
      </button>
      {open && (
        <Sheet title={text.helpers.deleteTitle(helper.name)} onClose={() => { setOpen(false); remove.reset() }}>
          <p className="mt-2 text-lg text-muted">{text.helpers.deleteBody}</p>
          <ErrorNote error={remove.error} className="mt-4" />
          <div className="mt-6 grid gap-3">
            <Button
              tone="danger"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(helper.id, {
                  onSuccess: () => {
                    toast(text.deleted)
                    navigate('/pembina', { replace: true })
                  },
                })
              }
            >
              {remove.isPending ? text.deleting : text.helpers.delete}
            </Button>
            <Button tone="plain" onClick={() => { setOpen(false); remove.reset() }}>{text.cancel}</Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
