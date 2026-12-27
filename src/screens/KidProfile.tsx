import { useQuery } from '@tanstack/react-query'
import { Merge, MessageCircle, Minus, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Scenery } from '../components/Art'
import { Loaded, ScopePicker, useToast } from '../components/data'
import { BackButton, ErrorNote } from '../components/form'
import { Avatar, Button, Chip, keyStyle, Sheet } from '../components/ui'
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
  type CountedCategory,
  type Gemar,
} from '../domain/points'
import { whatsappNumber } from '../domain/report'
import { formatClock, formatMediumDate, formatShortDate, jakartaDate, toInstant } from '../domain/time'
import { ageText, categoryText, completenessText, errorText, staffName, text } from '../text/id'
import { CardStatus } from './KidCard'
import { KidShepherd } from './KidShepherd'

const { points: hasPoints, cards: hasCards, shepherding: hasShepherds } = branch.features
/** Jumlah stiker yang langsung terlihat. Sisanya ada di rincian. */
const STICKERS = 15
/** PO-8 */
const GEMAR_CHOICES = [null, ...(Object.keys(GEMAR_POINTS) as Gemar[])]

export const MissingKid = () => (
  <div className="px-6 pt-20 text-center">
    <h1 className="text-2xl">{text.profile.notFound}</h1>
    <Link to="/anak" className="key mt-5" style={keyStyle('primary')}>{text.back}</Link>
  </div>
)

export function KidProfile() {
  const { kidId = '' } = useParams()
  const { scope } = useData()
  const query = useKid(kidId, scope)
  return <Loaded query={query}>{(detail) => (detail ? <Profile detail={detail} /> : <MissingKid />)}</Loaded>
}

function Profile({ detail }: { detail: KidDetail }) {
  const { today, scope } = useData()
  const { role } = useSession()
  const { kid } = detail
  return (
    <div>
      <header className="relative overflow-hidden bg-sky px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-24 lg:px-8 lg:pt-6 lg:pb-28">
        <Scenery kids={false} className="absolute inset-x-0 -bottom-6 h-36 w-full lg:h-48" />
        <div className="relative mx-auto flex max-w-5xl items-center justify-between">
          <BackButton fallback="/anak" className="hover:bg-surface/40!" />
          <Link to={`/anak/${kid.id}/ubah`} className="key text-base" style={keyStyle('plain')}>
            <Pencil size={18} strokeWidth={3} aria-hidden="true" />
            {text.edit}
          </Link>
        </div>
      </header>

      <div className="relative mx-auto -mt-14 max-w-5xl px-4 lg:px-8">
        <div className="flex flex-col items-center text-center lg:flex-row lg:items-start lg:gap-5 lg:text-left">
          <span className="rounded-full border-[6px] border-canvas"><Avatar id={kid.id} name={kid.name} size={112} /></span>
          <div className="lg:mt-16">
            <h1 className="mt-1 text-3xl leading-tight">{kid.name}</h1>
            <p className="text-lg font-bold text-muted">
              {ageText(ageOn(kid.birthDate, today))}
              {kid.groupName && `, ${kid.groupName}`}
            </p>
            <p className="font-bold tracking-wide text-muted tabular-nums">{kid.id}</p>
          </div>
        </div>

        {/* Di HP poin atau kartu tampil setelah kehadiran, sebelum data diri. Di laptop keduanya punya kolom sendiri. */}
        <div className="mt-6 grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="contents lg:grid lg:gap-4">
            <section className="card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-xl">{text.profile.attendance}</h2>
                  <p className="font-bold text-muted">{text.profile.attendanceCount(detail.attended)}</p>
                </div>
                <ScopePicker />
              </div>
              <StickerBook days={detail.days} />
              {detail.attended > 0 && <History days={detail.days} />}
            </section>
            <Bio kid={kid} />
          </div>
          <div className="order-1 grid gap-4 lg:order-none">
            {hasPoints && <PointsPanel key={`${kid.id} ${scope}`} kidId={kid.id} points={detail.points} />}
            {hasCards && <CardStatus kid={kid} />}
            {hasShepherds && role === 'superadmin' && <KidShepherd kid={kid} />}
          </div>
        </div>
        {role === 'superadmin' && <Danger kid={kid} />}
      </div>
    </div>
  )
}

function History({ days }: { days: KidDetail['days'] }) {
  return (
    <details className="mt-4 border-t-2 border-line pt-1">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.profile.historyMore}</summary>
      <ul className="divide-y-2 divide-line">
        {days.toReversed().flatMap((day) =>
          day.attended.map((item) => (
            <li key={item.serviceId} className="flex justify-between gap-4 py-2.5">
              <span>
                <span className="block font-extrabold">{item.name}</span>
                <span className="text-muted">
                  {formatMediumDate(day.date)}, {formatClock(toInstant(day.date, item.time))}
                </span>
              </span>
              <span className="shrink-0 font-semibold text-muted">{text.profile.methods[item.method]}</span>
            </li>
          )),
        )}
      </ul>
    </details>
  )
}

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
              <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
            </div>
          </>
        )}
      </Loaded>
    </Sheet>
  )
}

/** Riwayat hadir sebagai buku stiker, satu tempat untuk tiap tanggal ibadah. */
function StickerBook({ days }: { days: KidDetail['days'] }) {
  if (days.length === 0) return <p className="mt-3 text-muted">{text.profile.noDays}</p>
  return (
    <ul className="mt-4 grid grid-cols-5 gap-x-2 gap-y-3 sm:grid-cols-7 lg:grid-cols-6">
      {days.slice(-STICKERS).map(({ date, attended }) => (
        <li key={date} className="flex flex-col items-center gap-1">
          <span
            className={`inline-flex size-12 items-center justify-center rounded-full ${
              attended.length > 0 ? 'bg-sun text-shade shadow-[0_3px_0_var(--sun-edge)]' : 'border-[3px] border-dashed border-line'
            }`}
          >
            {attended.length > 0 && <Star size={24} strokeWidth={2.5} fill="#fff" aria-hidden="true" />}
          </span>
          <span className="text-xs font-bold text-muted">
            {formatShortDate(date)}
            <span className="sr-only">, {attended.length > 0 ? text.profile.present : text.profile.absent}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

const TILE: Record<CountedCategory, string> = {
  kehadiran: 'var(--blue-soft)',
  menaraDoa: 'var(--purple-soft)',
  hafalan: 'var(--amber-soft)',
  jiwaBaru: 'var(--pink-soft)',
  aktivitas: 'var(--green-soft)',
}

function PointsPanel({ kidId, points: saved }: { kidId: string; points: KidDetail['points'] }) {
  const { scope, currentScope } = useData()
  // PR-4: poin periode yang sudah ditutup hanya bisa dilihat.
  const locked = scope !== currentScope
  const { points, problem, change } = usePointChanges(kidId, scope, saved)
  return (
    <section className="card p-5">
      <h2 className="text-xl">{text.profile.points}</h2>
      <p className="font-display text-6xl leading-none font-extrabold text-primary tabular-nums">{points.total}</p>
      <p className="font-bold text-muted">{text.profile.pointsTotal(scope)}</p>
      {locked && <p className="mt-3 rounded-2xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.profile.pointsLocked(scope)}</p>}
      <div role="alert">
        {problem && (
          <p className="mt-3 rounded-2xl bg-danger-soft px-4 py-3 font-bold text-danger-edge">
            {problem === 'offline' ? text.points.unsure : errorText(problem)}
          </p>
        )}
      </div>
      <ul className="mt-4 space-y-2.5">
        {COUNTED_CATEGORIES.map((category) => (
          <li key={category} className="flex items-center gap-2 rounded-2xl py-2 pr-2 pl-4" style={{ background: TILE[category] }}>
            <span className="flex-1 font-extrabold">{categoryText[category]}</span>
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
        <p className="font-extrabold">{points.gemar ?? text.profile.gemarNone}</p>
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
    <details className="mt-5 border-t-2 border-line pt-1" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-primary">{text.points.history}</summary>
      {open && (
        <Loaded query={query}>
          {(entries) => (
            <>
              {entries.length === 0 && <p className="font-bold">{text.points.historyEmpty}</p>}
              <ul className="divide-y-2 divide-line">
                {entries.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="font-extrabold">{entryTitle(entry)}</p>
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
      className="inline-flex size-11 items-center justify-center rounded-full bg-surface text-ink active:scale-90 disabled:opacity-35"
    >
      {children}
    </button>
  )
}

function Bio({ kid }: { kid: KidRecord }) {
  const number = whatsappNumber(kid.mobile)
  const rows: [string, ReactNode][] = [
    [text.profile.birthDate, kid.birthDate && formatMediumDate(kid.birthDate)],
    [text.profile.parent, kid.parentName],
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
          <MessageCircle size={20} strokeWidth={2.8} aria-hidden="true" />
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
    <section className="card order-2 p-5 lg:order-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl">{text.profile.bio}</h2>
        {hasCards && (
          <p className={`rounded-full px-3 py-1 text-sm font-bold ${kid.completeness === 'kurang' ? 'bg-warn-soft text-warn' : 'bg-success-soft text-success'}`}>
            {completenessText[kid.completeness]}
          </p>
        )}
      </div>
      <dl className="mt-1 divide-y-2 divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-2.5">
            <dt className="shrink-0 font-semibold text-muted">{label}</dt>
            <dd className={`min-w-0 text-right font-extrabold break-words ${value ? '' : 'text-warn'}`}>{value || text.profile.missing}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
