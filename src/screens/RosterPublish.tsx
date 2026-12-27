import { BellRing, CheckCircle2, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Loaded, useToast } from '../components/data'
import { ErrorNote } from '../components/form'
import { Button, Sheet } from '../components/ui'
import type { Roster, RosterNews } from '../data/api'
import { useAction, useData } from '../data/provider'
import { useRosterNews } from '../data/roster'
import type { RosterCell } from '../domain/roster'
import { formatMediumDate, jakartaDate } from '../domain/time'
import { monthTitle, text } from '../text/id'

const copy = text.roster.publish
type See = (state: 'kosong' | 'bermasalah') => void

/** JD-11 dan NT-1: status jadwal bulan itu, hanya untuk superadmin. */
export function PublishBar({ roster, month, cells, onSee }: { roster: Roster; month: string; cells: RosterCell[]; onSee: See }) {
  const { today } = useData()
  const [open, setOpen] = useState(false)
  const past = month < today.slice(0, 7)
  const news = useRosterNews(month, !past)
  const draft = roster.publishedAt === null
  const waiting = draft ? 0 : (news.data?.length ?? 0)
  if (past) return null
  if (!draft && waiting === 0)
    return (
      <p className="mt-3 flex items-center gap-2 font-bold text-success">
        <CheckCircle2 size={20} strokeWidth={2.8} aria-hidden="true" className="shrink-0" />
        {copy.since(formatMediumDate(jakartaDate(new Date(roster.publishedAt!))))}
      </p>
    )
  const Icon = draft ? EyeOff : BellRing
  return (
    <section aria-label={draft ? copy.draft(monthTitle(month)) : copy.changed(waiting)} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-warn-soft px-4 py-3">
      <Icon size={26} strokeWidth={2.6} aria-hidden="true" className="shrink-0 text-warn" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="leading-tight font-extrabold text-warn">{draft ? copy.draft(monthTitle(month)) : copy.changed(waiting)}</p>
        <p className="text-[0.95rem] leading-snug">{draft ? copy.draftBody : copy.changedBody}</p>
      </div>
      <Button className="max-sm:w-full" onClick={() => setOpen(true)}>{draft ? copy.open : copy.tell}</Button>
      {open && <PublishSheet draft={draft} month={month} cells={cells} news={news} onSee={onSee} onClose={() => setOpen(false)} />}
    </section>
  )
}

function PublishSheet({ draft, month, cells, news, onSee, onClose }: { draft: boolean; month: string; cells: RosterCell[]; news: ReturnType<typeof useRosterNews>; onSee: See; onClose: () => void }) {
  const toast = useToast()
  const publish = useAction((api) => api.publishRoster(month))
  const empty = cells.filter((cell) => cell.items.length === 0).length
  const problems = cells.filter((cell) => cell.items.some((item) => item.problems.length > 0)).length
  const see: See = (state) => {
    onSee(state)
    onClose()
  }
  return (
    <Sheet title={draft ? copy.title(monthTitle(month)) : copy.tellTitle} onClose={onClose}>
      {draft && <p className="mt-1 text-muted">{copy.body}</p>}
      <div className="mt-4 space-y-3">
        {draft && empty > 0 && <Warning onSee={() => see('kosong')}>{copy.empty(empty)}</Warning>}
        {problems > 0 && <Warning onSee={() => see('bermasalah')}>{copy.problems(problems)}</Warning>}
        <Loaded query={news}>
          {(people) => {
            const reached = people.filter((person) => person.reached)
            const missed = people.filter((person) => !person.reached)
            return (
              <>
                {reached.length > 0 && <People title={copy.reached(reached.length)} people={reached} />}
                {missed.length > 0 && <People title={copy.missed(missed.length)} body={copy.missedBody} people={missed} />}
              </>
            )
          }}
        </Loaded>
      </div>
      <ErrorNote error={publish.error} className="mt-4" />
      <div className="mt-5 grid grid-cols-2 gap-3">
        {/* Tunggu sampai terlihat siapa yang perlu dikabari sendiri. */}
        <Button
          disabled={publish.isPending || news.isPending}
          onClick={() =>
            publish.mutate(undefined, {
              onSuccess: () => {
                toast(draft ? copy.done(monthTitle(month)) : copy.told)
                onClose()
              },
            })
          }
        >
          {publish.isPending ? copy.sending : draft ? copy.yes : copy.tellYes}
        </Button>
        <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
      </div>
    </Sheet>
  )
}

const Warning = ({ onSee, children }: { onSee: () => void; children: string }) => (
  <div className="flex items-center justify-between gap-3 rounded-2xl bg-warn-soft py-1.5 pr-2 pl-4">
    <p className="leading-snug font-bold text-warn">{children}</p>
    <button type="button" onClick={onSee} className="min-h-11 shrink-0 rounded-xl px-3 font-extrabold text-primary underline underline-offset-4">{copy.see}</button>
  </div>
)

const People = ({ title, body, people }: { title: string; body?: string; people: RosterNews[] }) => (
  <section className="rounded-2xl bg-canvas px-4 py-3">
    <h3 className="text-lg leading-tight">{title}</h3>
    {body && <p className="mt-0.5 leading-snug text-muted">{body}</p>}
    <p className="mt-1.5 max-h-40 overflow-y-auto leading-snug font-bold">{people.map((person) => (person.removed ? copy.removed(person.name) : person.name)).join(', ')}</p>
  </section>
)
