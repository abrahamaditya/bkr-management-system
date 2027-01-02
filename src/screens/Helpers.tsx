import { Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { KidTrio } from '../components/Art'
import { Loaded, useToast } from '../components/data'
import { Duties } from '../components/Duties'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { CalledName, Searched } from '../components/Highlight'
import { ErrorNote, ProfileHead } from '../components/form'
import { Blank, Frame } from '../components/Frame'
import { Page } from '../components/Page'
import { LinkRow, Rows } from '../components/rows'
import { TeamPanel } from '../components/TeamPanel'
import { TeamTags } from '../components/TeamTag'
import { AddLink, Avatar, Button, Dismiss, keyStyle, QUIET, Sheet } from '../components/ui'
import { branch } from '../config/current'
import type { HelperDetail, HelperRecord } from '../data/api'
import { useAction } from '../data/provider'
import { useHelper, useHelperFaith, useHelpers } from '../data/roster'
import { useReportPosts } from '../data/service-report'
import { calledAs, matchesHelper, membershipsOf } from '../domain/helper'
import { baptismText, coolText, HELPER_SORTS, helperFields, komText, type TeamHelper } from '../domain/lists'
import { dotted, formatLongDate, formatMediumDate } from '../domain/time'
import { text } from '../text/id'
import { AppointButton } from './ReportPostSheet'

/** Pasukan hanya dipakai untuk menyusun jadwal, jadi tidak ada di Arcadia. */
const hasRoster = branch.features.serviceSchedule

export function Helpers() {
  const { role } = useSession()
  const query = useHelpers()
  const book = useReportPosts().data
  const faith = useHelperFaith(hasRoster && role === 'superadmin').data
  const all = useMemo<TeamHelper[]>(
    () => (query.data ?? []).map((helper) => ({ ...helper, memberships: membershipsOf(helper, book), faith: faith?.find((item) => item.helperId === helper.id) })),
    [query.data, book, faith],
  )
  // Setiap ibadah dengan pasukannya. Yang belum punya pasukan disebut dengan namanya sendiri (PB-7).
  const places = useMemo(() => [...new Set([...(book?.services ?? []), ...(book?.posts ?? []).map((item) => item.service)])].map((service) => {
    const team = book!.teams.find((item) => item.service === service)
    return { service, team, name: team?.name ?? service }
  }), [book])
  const fields = useMemo(() => helperFields(all, hasRoster, role === 'superadmin' ? places.map((place) => place.name) : [], faith !== undefined), [all, places, role, faith])
  const tools = useList(all, { fields, sorts: HELPER_SORTS, match: matchesHelper })
  const chosen = places.filter((place) => tools.values.pasukan?.includes(place.name))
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
              <ListBar tools={tools} count={text.helpers.count} search={text.helpers.searchLabel} quick={hasRoster ? 'pasukan' : undefined} />
              {book && chosen.length > 0 && (
                <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
                  {chosen.map(({ service, team }) => (
                    <TeamPanel key={service} service={service} team={team} posts={book.posts.filter((item) => item.service === service)}>
                      {role === 'superadmin' && <AppointButton service={service} className={QUIET}>{text.reportPosts.setLeaders}</AppointButton>}
                    </TeamPanel>
                  ))}
                </div>
              )}
              <ListCount tools={tools} count={text.helpers.count} />
              {tools.shown.length === 0 ? <NoMatch tools={tools}>{text.helpers.empty}</NoMatch> : <Rows columns={hasRoster ? [text.helpers.name, text.helpers.standing, text.helpers.teams] : undefined}><Searched query={tools.search}>{tools.shown.map((helper) => <Row key={helper.id} helper={helper} />)}</Searched></Rows>}
            </>
          )
        }
      </Loaded>
    </Page>
  )
}

/** Keterangan di kolom tengah. Di HP sebaris dengan pasukannya. */
const FACT = 'mr-2.5 inline-block lg:mr-0 lg:block'

/** Status pelayanan (PB-8) dan status aktifnya. */
const Status = ({ helper }: { helper: TeamHelper }) => (
  <>
    {helper.standing ? <span className={`${FACT} text-ink`}>{text.helpers.standings[helper.standing]}</span> : <span className="hidden lg:block">{text.profile.missing}</span>}
    {!helper.active && <span className={`${FACT} font-bold`}>{text.helpers.inactive}</span>}
  </>
)

const Row = ({ helper }: { helper: TeamHelper }) => (
  <LinkRow
    to={`/pembina/${helper.id}`}
    lead={<Avatar id={helper.id} name={helper.name} />}
    title={helper.name}
    under={calledAs(helper) && <CalledName>{calledAs(helper)!}</CalledName>}
    middle={hasRoster && <Status helper={helper} />}
  >
    {hasRoster ? (helper.memberships.length > 0 ? <TeamTags memberships={helper.memberships} /> : text.helpers.noTeam) : !helper.active && <span className="font-bold">{text.helpers.inactive}</span>}
  </LinkRow>
)

export const MissingHelper = () => (
  <Blank>
    <h1 className="text-2xl leading-tight">{text.helpers.notFound}</h1>
    <Link to="/pembina" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
  </Blank>
)

export function HelperProfile() {
  const { helperId = '' } = useParams()
  return <Loaded page query={useHelper(helperId)}>{(detail) => (detail ? <Profile detail={detail} /> : <MissingHelper />)}</Loaded>
}

function Profile({ detail: { helper, faith, upcoming, leaves, leaveItems } }: { detail: HelperDetail }) {
  const { role } = useSession()
  const memberships = membershipsOf(helper, useReportPosts().data)
  const rows: [string, string | null][] = [
    [text.helpers.nickname, helper.nickname && text.account.kak(helper.nickname)],
    [text.profile.mobile, helper.mobile],
    [text.profile.birthDate, helper.birthDate && formatMediumDate(helper.birthDate)],
    ...(hasRoster ? [[text.helpers.standing, helper.standing && text.helpers.standings[helper.standing]] as [string, string | null]] : []),
    // PB-8
    ...(hasRoster && role === 'superadmin'
      ? ([[text.helpers.kom, komText(faith?.kom)], [text.helpers.baptism, baptismText(faith?.baptized)], [text.helpers.cool, coolText(faith?.cool)]] as [string, string | null][])
      : []),
  ]
  return (
    <Frame
      head={
        <ProfileHead
          fallback="/pembina"
          edit={role === 'superadmin' ? `/pembina/${helper.id}/ubah` : null}
          picture={<Avatar id={helper.id} name={helper.name} size={96} />}
          name={helper.name}
        >
          {!helper.active && <p className="font-bold">{text.helpers.inactive}</p>}
        </ProfileHead>
      }
    >
      <div className={`grid gap-4 ${hasRoster ? 'lg:grid-cols-2 lg:items-start' : 'max-w-2xl'}`}>
        {hasRoster && (
          <section aria-label={text.helpers.upcoming} className="card p-5 sm:p-6">
            <h2 className="text-lg">{text.helpers.upcoming}</h2>
            {upcoming.length === 0 ? (
              <p className="mt-1 text-muted">{text.helpers.noUpcoming}</p>
            ) : (
              <ol className="mt-5 grid gap-7">
                {[...new Set(upcoming.map((item) => item.day))].map((day) => (
                  <li key={day}>
                    <h3 className="mb-3 leading-tight font-bold text-muted">{formatLongDate(day)}</h3>
                    <Duties tasks={upcoming.filter((item) => item.day === day).map((item) => ({ ...item, name: item.task }))} heading="h4" />
                  </li>
                ))}
              </ol>
            )}
            {(leaveItems?.length ?? leaves.length) > 0 && (
              <p className="mt-3 font-bold text-warn">
                {text.helpers.leaves}:{' '}
                {leaveItems && leaveItems.length > 0
                  ? leaveItems.map((item) => (item.service ? `${formatMediumDate(item.day)} (${item.service})` : formatMediumDate(item.day))).join(', ')
                  : leaves.map(formatMediumDate).join(', ')}
              </p>
            )}
          </section>
        )}
        <div className="grid gap-4">
          {hasRoster && (
            <section aria-label={text.helpers.teams} className="card p-5 sm:p-6">
              <h2 className="text-lg">{text.helpers.teams}</h2>
              {memberships.length === 0 ? (
                <p className="mt-1 font-bold text-warn">{text.helpers.noTeam}</p>
              ) : (
                <ul className="mt-4 grid gap-4">
                  {memberships.map((item) => (
                    <li key={item.team} className="grid gap-1.5">
                      <TeamTags memberships={[item]} />
                      {item.services.map(({ name, time }) => <span key={name} className="pl-3 text-[0.95rem] leading-snug text-muted">{text.helpers.teamAt(name, dotted(time))}</span>)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <section aria-label={text.helpers.bio} className="card p-5 sm:p-6">
            <h2 className="text-lg">{text.helpers.bio}</h2>
            <dl className="mt-1 divide-y divide-line">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className={`text-right font-bold ${value ? '' : 'text-warn'}`}>{value ?? text.profile.missing}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
      {role === 'superadmin' && <DeleteHelper helper={helper} />}
    </Frame>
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
            <Dismiss onClick={() => { setOpen(false); remove.reset() }}>{text.cancel}</Dismiss>
          </div>
        </Sheet>
      )}
    </div>
  )
}
