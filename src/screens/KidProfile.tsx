import { useQuery } from '@tanstack/react-query'
import { Merge, Minus, Plus, Star, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, ScopePicker, useToast } from '../components/data'
import { ErrorNote, ProfileHead } from '../components/form'
import { Blank, Frame } from '../components/Frame'
import { Panel } from '../components/picker'
import { Avatar, Button, Chip, Dismiss, keyStyle, OneTimeTag, ROUND, Sheet } from '../components/ui'
import { WhatsAppIcon } from '../components/WhatsAppIcon'
import { branch } from '../config/current'
import type { KidDetail, KidRecord, PointEntry } from '../data/api'
import { usePointChanges, usePointHistory } from '../data/points'
import { useAction, useData, useKid } from '../data/provider'
import { ageOn } from '../domain/age'
import {
  COUNTED_CATEGORIES,
  GEMAR_POINTS,
  gemarPoints,
  POINT_STEP,
  type Gemar,
} from '../domain/points'
import { whatsappNumber } from '../domain/report'
import { recordedLate } from '../domain/attendance'
import { formatClock, formatLongDate, formatMediumDate, formatShortDate, jakartaDate, toInstant } from '../domain/time'
import { errorText } from '../lib/connection'
import { ageText, categoryText, completenessText, staffName, text } from '../text/id'
import { CardStatus } from './KidCard'
import { KidShepherd } from './KidShepherd'

const { points: hasPoints, cards: hasCards, shepherding: hasShepherds, scan: hasScan } = branch.features
type KidDay = KidDetail['days'][number]
/** Jumlah stiker yang langsung terlihat. Sisanya ada di rincian. */
const STICKERS = 15
/** PO-8 */
const GEMAR_CHOICES = [null, ...(Object.keys(GEMAR_POINTS) as Gemar[])]

export const MissingKid = () => (
  <Blank>
    <h1 className="text-2xl leading-tight">{text.profile.notFound}</h1>
    <Link to="/anak" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
  </Blank>
)

export function KidProfile() {
  const { kidId = '' } = useParams()
  const { scope } = useData()
  const query = useKid(kidId, scope)
  return <Loaded page query={query}>{(detail) => (detail ? <Profile detail={detail} /> : <MissingKid />)}</Loaded>
}

function Profile({ detail }: { detail: KidDetail }) {
  const { today, scope } = useData()
  const { role } = useSession()
  const { kid } = detail
  return (
    <Frame
      head={
        <ProfileHead fallback="/anak" edit={`/anak/${kid.id}/ubah`} picture={<Avatar id={kid.id} name={kid.name} size={104} />} name={kid.name}>
          <p>
            {ageText(ageOn(kid.birthDate, today))}
            {kid.groupName && `, ${kid.groupName}`}
          </p>
          <p className="tabular-nums">{kid.id}</p>
          {kid.oneTime && <p className="mt-1.5"><OneTimeTag /></p>}
        </ProfileHead>
      }
    >
      {/* Di HP poin atau kartu tampil setelah kehadiran, sebelum data diri. Di laptop keduanya punya kolom sendiri. */}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="contents lg:grid lg:gap-5">
          <section className="card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg">{text.profile.attendance}</h2>
                <p className="font-bold text-muted">{text.profile.attendanceCount(detail.attended)}</p>
              </div>
              <ScopePicker />
            </div>
            <StickerBook days={detail.days} />
            {detail.attended > 0 && <History days={detail.days} />}
          </section>
          <Bio kid={kid} />
        </div>
        <div className="order-1 grid gap-5 lg:order-none">
          {hasPoints && <PointsPanel key={`${kid.id} ${scope}`} kidId={kid.id} points={detail.points} />}
          {hasCards && <CardStatus kid={kid} />}
          {hasShepherds && role === 'superadmin' && <KidShepherd kid={kid} />}
        </div>
      </div>
      {role === 'superadmin' && <Danger kid={kid} />}
    </Frame>
  )
}

function History({ days }: { days: KidDetail['days'] }) {
  return (
    <details className="mt-6 border-t border-line pt-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.profile.historyMore}</summary>
      <ul className="divide-y divide-line">
        {days
          .filter((day) => day.attended.length > 0)
          .toReversed()
          .map((day) => (
            <li key={day.date} className="py-2.5">
              <p className="flex justify-between gap-4 text-[0.95rem] font-bold text-muted">
                {formatMediumDate(day.date)}
                {day.attended.length > 1 && <span className="text-primary">{text.profile.times(day.attended.length)}</span>}
              </p>
              <Attended day={day} />
            </li>
          ))}
      </ul>
    </details>
  )
}

function checkedIn(date: string, { time, attendedAt, method }: KidDay['attended'][number]) {
  const at = new Date(attendedAt)
  if (recordedLate({ date, time }, at)) return text.profile.recorded(formatMediumDate(jakartaDate(at)), formatClock(at))
  return text.profile.checkedIn(formatClock(at), hasScan ? text.profile.methods[method] : undefined)
}

/** Yang diikuti di satu tanggal: jam mulainya, namanya, lalu jam dan cara absennya. */
const Attended = ({ day }: { day: KidDay }) => (
  <ul>
    {day.attended.map((item) => (
      <li key={item.serviceId} className="mt-1.5 flex gap-3">
        <span className="w-11 shrink-0 font-bold tabular-nums">{formatClock(toInstant(day.date, item.time))}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{item.name}</span>
          <span className="block text-[0.95rem] text-muted">{checkedIn(day.date, item)}</span>
        </span>
      </li>
    ))}
  </ul>
)

function Danger({ kid }: { kid: KidRecord }) {
  const [deleting, setDeleting] = useState(false)
  return (
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      <Link to={`/anak/${kid.id}/gabung`} className="flex min-h-12 items-center gap-2 rounded-full px-5 font-bold text-muted hover:bg-line/60">
        <Merge size={20} strokeWidth={2.8} aria-hidden="true" />
        {text.merge.open}
      </Link>
      <button type="button" onClick={() => setDeleting(true)} className="flex min-h-12 items-center gap-2 rounded-full px-5 font-bold text-danger hover:bg-danger-soft">
        <Trash2 size={20} strokeWidth={2.8} aria-hidden="true" />
        {text.profile.delete}
      </button>
      {deleting && <DeleteKid kid={kid} onClose={() => setDeleting(false)} />}
    </div>
  )
}

function DeleteKid({ kid, onClose }: { kid: KidRecord; onClose: () => void }) {
  const { api } = useData()
  const navigate = useNavigate()
  const toast = useToast()
  const preview = useQuery({ queryKey: ['kid-delete', kid.id], queryFn: () => api.kidDeletePreview(kid.id), staleTime: 0 })
  const remove = useAction((client, id: string) => client.deleteKid(id), (id) => id)
  return (
    <Sheet title={text.profile.deleteTitle(kid.name)} onClose={onClose}>
      <Loaded query={preview}>
        {(lost) => (
          <>
            <p className="mt-2 text-lg text-muted">{text.profile.deleteBody(lost.attendance, hasPoints ? lost.points : null)}</p>
            <ErrorNote error={remove.error} className="mt-4" />
            <div className="mt-6 grid gap-3">
              <Button
                tone="danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(kid.id, {
                    onSuccess: () => {
                      toast(text.deleted)
                      navigate('/anak', { replace: true })
                    },
                  })
                }
              >
                {remove.isPending ? text.deleting : text.profile.delete}
              </Button>
              <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
            </div>
          </>
        )}
      </Loaded>
    </Sheet>
  )
}

/** Satu bintang untuk setiap ibadah yang diikuti. Lebih dari satu dalam sehari, stikernya memanjang. */
function Sticker({ stars }: { stars: number }) {
  if (stars === 0) return <span className="size-12 rounded-full border-[3px] border-dashed border-line" />
  return (
    <span className={`inline-flex h-12 items-center justify-center rounded-full bg-sun text-shade shadow-[0_3px_0_var(--sun-edge)] transition group-hover:brightness-105 group-active:translate-y-[3px] group-active:shadow-none ${stars > 1 ? 'w-full max-w-16' : 'w-12'}`}>
      {Array.from({ length: Math.min(stars, 3) }, (_, i) => (
        <Star key={i} size={stars > 2 ? 18 : 24} strokeWidth={2.5} fill="#fff" aria-hidden="true" className={stars > 2 ? '-mx-px' : ''} />
      ))}
    </span>
  )
}

/** Riwayat hadir sebagai buku stiker, satu tempat untuk tiap tanggal ibadah. Bintangnya ditekan untuk melihat ibadahnya. */
function StickerBook({ days }: { days: KidDetail['days'] }) {
  const [open, setOpen] = useState<{ day: KidDay; anchor: HTMLElement } | null>(null)
  if (days.length === 0) return <p className="mt-3 text-muted">{text.profile.noDays}</p>
  return (
    <>
      <ul className="mt-6 grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-7 lg:grid-cols-6">
        {days.slice(-STICKERS).map((day) => {
          const times = day.attended.length
          const sticker = (
            <>
              <Sticker stars={times} />
              <span className="text-center text-xs font-bold text-muted">
                {formatShortDate(day.date)}
                <span className="sr-only">, {times > 0 ? text.profile.present : text.profile.absent}</span>
                {times > 1 && <span className="block text-primary">{text.profile.times(times)}</span>}
              </span>
            </>
          )
          const look = 'flex w-full flex-col items-center gap-1'
          return (
            <li key={day.date}>
              {times > 0 ? (
                <button type="button" aria-haspopup="dialog" onClick={(event) => setOpen({ day, anchor: event.currentTarget })} className={`group rounded-2xl ${look}`}>{sticker}</button>
              ) : (
                <div className={look}>{sticker}</div>
              )}
            </li>
          )
        })}
      </ul>
      {open && (
        <Panel anchor={open.anchor} title={formatLongDate(open.day.date)} className="outline-none!" onClose={() => setOpen(null)}>
          <div className="px-6 pb-6 sm:py-4 sm:pr-7 sm:pl-5">
            <p className="font-bold text-muted max-sm:hidden">{formatLongDate(open.day.date)}</p>
            <Attended day={open.day} />
          </div>
        </Panel>
      )}
    </>
  )
}

function PointsPanel({ kidId, points: saved }: { kidId: string; points: KidDetail['points'] }) {
  const { scope, currentScope } = useData()
  // PR-4: poin periode yang sudah ditutup hanya bisa dilihat.
  const locked = scope !== currentScope
  const { points, problem, change } = usePointChanges(kidId, scope, saved)
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-lg">{text.profile.points}</h2>
      <p className="font-display text-6xl leading-none font-extrabold text-primary tabular-nums">{points.total}</p>
      <p className="font-bold text-muted">{text.profile.pointsTotal(scope)}</p>
      {locked && <p className="mt-3 rounded-3xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.profile.pointsLocked(scope)}</p>}
      <div role="alert">
        {problem && (
          <p className="mt-3 rounded-3xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">
            {problem === 'offline' ? text.points.unsure : errorText(problem)}
          </p>
        )}
      </div>
      <ul className="mt-3 divide-y divide-line">
        {COUNTED_CATEGORIES.map((category) => (
          <li key={category} className="flex items-center gap-1 py-2">
            <span className="flex-1">{categoryText[category]}</span>
            {!locked && (
              <Step label={text.profile.subtract(categoryText[category])} disabled={points[category] === 0} onClick={() => change({ category, delta: -POINT_STEP })}>
                <Minus size={22} strokeWidth={3.4} />
              </Step>
            )}
            <span className="min-h-11 w-12 content-center text-center font-display text-xl font-bold tabular-nums">{points[category]}</span>
            {!locked && (
              <Step label={text.profile.add(categoryText[category])} onClick={() => change({ category, delta: POINT_STEP })}>
                <Plus size={22} strokeWidth={3.4} />
              </Step>
            )}
          </li>
        ))}
      </ul>
      <h3 className="mt-5 flex justify-between text-lg">
        {text.profile.gemar}
        <span className="tabular-nums">{gemarPoints(points.gemar)}</span>
      </h3>
      {locked ? (
        <p className="font-bold">{points.gemar ?? text.profile.gemarNone}</p>
      ) : (
        <div role="group" aria-label={text.profile.gemar} className="mt-2 flex flex-wrap gap-2">
          {GEMAR_CHOICES.map((gemar) => (
            <Chip key={gemar} active={points.gemar === gemar} onClick={() => points.gemar !== gemar && change({ gemar })}>
              {gemar ?? text.profile.gemarNone}
            </Chip>
          ))}
        </div>
      )}
      <PointHistory kidId={kidId} period={scope} />
    </section>
  )
}

/** PO-10 */
function PointHistory({ kidId, period }: { kidId: string; period: string }) {
  const [open, setOpen] = useState(false)
  const query = usePointHistory(kidId, period, open)
  return (
    <details className="mt-5 border-t border-line pt-1" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.points.history}</summary>
      {open && (
        <Loaded query={query}>
          {(entries) => (
            <>
              {entries.length === 0 && <p className="font-bold">{text.points.historyEmpty}</p>}
              <ul className="divide-y divide-line">
                {entries.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="font-bold">{entryTitle(entry)}</p>
                    {entry.reason && entry.reason !== 'manual' && <p>{text.points.reasons[entry.reason](entry.service ?? '')}</p>}
                    <p className="text-muted">
                      {text.points.by(
                        staffName(entry.by, entry.role),
                        formatMediumDate(jakartaDate(new Date(entry.at))),
                        formatClock(new Date(entry.at)),
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-muted">{text.points.historyNote}</p>
            </>
          )}
        </Loaded>
      )}
    </details>
  )
}

function entryTitle({ category, change, after }: PointEntry) {
  if (category === 'gemar' || change === null) return text.points.rated(after)
  return change > 0 ? text.points.rose(categoryText[category], change) : text.points.fell(categoryText[category], -change)
}

function Step({ label, children, ...props }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={`${ROUND} active:scale-90`}
    >
      {children}
    </button>
  )
}

function Bio({ kid }: { kid: KidRecord }) {
  const number = whatsappNumber(kid.mobile)
  const parents: [string, string | null][] = [
    [text.profile.father, kid.fatherName],
    [text.profile.mother, kid.motherName],
    [text.profile.guardian, kid.guardianName],
  ]
  const named = parents.filter(([, name]) => name)
  if (named.length === 0) named.push([text.profile.parent, null])
  const rows: [string, ReactNode][] = [
    [text.kids.status, kid.oneTime ? text.kids.oneTime : text.kids.regular],
    [text.profile.birthDate, kid.birthDate && formatMediumDate(kid.birthDate)],
    ...named,
    [
      text.profile.mobile,
      number ? (
        <a
          href={`https://wa.me/${number}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${kid.mobile}, ${text.followUp.chat}`}
          className="-my-2.5 inline-flex min-h-11 items-center gap-2 text-success"
        >
          <WhatsAppIcon size={24} />
          {kid.mobile}
        </a>
      ) : (
        kid.mobile
      ),
    ],
    [text.profile.school, kid.school],
    [text.profile.address, kid.address],
  ]
  return (
    <section className="card order-2 p-5 sm:p-6 lg:order-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">{text.profile.bio}</h2>
        {hasCards && kid.completeness === 'kurang' && <p className="font-bold text-warn">{completenessText.kurang}</p>}
      </div>
      <dl className="mt-3 divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-3.5">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className={`min-w-0 text-right font-bold break-words ${value ? '' : 'text-warn'}`}>{value || text.profile.missing}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
