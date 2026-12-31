import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { Loaded, useToast } from '../components/data'
import { ListBar, ListCount, NoMatch, useList } from '../components/filter'
import { Highlight, Searched } from '../components/Highlight'
import { ErrorNote, FormPage, SAVE_SIZE, SaveBar, useBack, useGuard } from '../components/form'
import { LongList } from '../components/LongList'
import { Avatar, Button, Chip } from '../components/ui'
import type { HelperRecord, KidSummary, Shepherd } from '../data/api'
import { useShepherds } from '../data/flock'
import { useAction, useData, useKids } from '../data/provider'
import { useHelpers } from '../data/roster'
import { ageOn } from '../domain/age'
import { matchesSearch } from '../domain/kid'
import { ageField, ageSorts, exactAgeField, lastField, lastSort, nameSort, percentField, percentSorts, shepherdField } from '../domain/lists'
import { ageText, text } from '../text/id'
import { MissingHelper } from './Helpers'

const copy = text.flock
type Filter = keyof typeof copy.filters
const SORTS = [nameSort<KidSummary>(), ...ageSorts<KidSummary>(), ...percentSorts<KidSummary>(), lastSort<KidSummary>()]

/** GB-2: superadmin memilih beberapa anak sekaligus untuk satu kakak. */
export function FlockForm() {
  const { helperId = '' } = useParams()
  const { scope } = useData()
  const [helpers, kids, shepherds] = [useHelpers(), useKids(scope), useShepherds()]
  const helper = helpers.data?.find((item) => item.id === helperId)
  if (helpers.data && !helper) return <MissingHelper />
  return (
    <FormPage title={helper ? copy.assignTitle(helper.name) : copy.assignTitle()} fallback={`/penggembalaan/${helperId}`} wide>
      <Loaded query={helpers}>
        {() => <Loaded query={kids}>{(all) => <Loaded query={shepherds}>{(pairs) => <Form helper={helper!} kids={all} pairs={pairs} />}</Loaded>}</Loaded>}
      </Loaded>
    </FormPage>
  )
}

function Form({ helper, kids, pairs }: { helper: HelperRecord; kids: KidSummary[]; pairs: Shepherd[] }) {
  const { today } = useData()
  const back = useBack(`/penggembalaan/${helper.id}`)
  const toast = useToast()
  const save = useAction((api, { add, remove }: { add: string[]; remove: string[] }) => api.changeFlock(helper.id, add, remove))
  const shepherdOf = new Map(pairs.map((pair) => [pair.kidId, pair]))
  const isOwn = (id: string) => shepherdOf.get(id)?.helperId === helper.id
  // Yang disimpan hanya perubahannya, jadi pembagian yang baru dibuat superadmin lain tidak tertimpa.
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set())
  const { leave, question } = useGuard(changed.size > 0)
  const picked = (id: string) => isOwn(id) !== changed.has(id)
  const toggle = (id: string) => {
    const next = new Set(changed)
    if (!next.delete(id)) next.add(id)
    setChanged(next)
  }

  const lists: Record<Filter, KidSummary[]> = {
    kosong: kids.filter((kid) => !shepherdOf.has(kid.id)),
    // Yang baru dilepas tetap terlihat, supaya bisa dibatalkan.
    dipilih: kids.filter((kid) => picked(kid.id) || changed.has(kid.id)),
    semua: kids,
  }
  const [filter, setFilter] = useState<Filter>(lists.kosong.length > 0 ? 'kosong' : 'semua')
  const fields = useMemo(
    () => [ageField<KidSummary>(today), exactAgeField<KidSummary>(today), percentField<KidSummary>(), lastField<KidSummary>(), ...(filter === 'kosong' ? [] : [shepherdField<KidSummary>(pairs)])],
    [today, pairs, filter],
  )
  const tools = useList(lists[filter], { fields, sorts: SORTS, match: matchesSearch, local: true })
  const { shown } = tools

  const changes = kids.filter((kid) => changed.has(kid.id))
  const add = changes.filter((kid) => !isOwn(kid.id)).map((kid) => kid.id)
  const remove = changes.filter((kid) => isOwn(kid.id)).map((kid) => kid.id)
  const moving = changes.filter((kid) => !isOwn(kid.id) && shepherdOf.has(kid.id))
  const count = kids.filter((kid) => picked(kid.id)).length
  return (
    <>
      <div role="group" aria-label={copy.filter} className="flex flex-wrap gap-2">
        {(Object.keys(copy.filters) as Filter[]).map((id) => (
          <Chip filter key={id} active={filter === id} onClick={() => setFilter(id)}>
            {copy.filters[id](id === 'dipilih' ? count : lists[id].length)}
          </Chip>
        ))}
      </div>
      <ListBar tools={tools} count={text.kids.count} search={text.kids.searchLabel} />
      <ListCount tools={tools} count={text.kids.count} />
      {shown.length === 0 ? (
        <NoMatch tools={tools}>{text.kids.empty}</NoMatch>
      ) : (
        <Searched query={tools.search}><ul className="card divide-y divide-line overflow-hidden">
          <LongList items={shown}>{(kid) => {
            const pair = shepherdOf.get(kid.id)
            return (
              <li key={kid.id} className="[contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
                <label className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2.5 has-checked:bg-primary-soft">
                  <Avatar id={kid.id} name={kid.name} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 row-title"><Highlight>{kid.name}</Highlight></span>
                    <span className="block text-[0.95rem] leading-snug text-muted">
                      {ageText(ageOn(kid.birthDate, today))}
                      {pair && pair.helperId !== helper.id && <span className="font-bold text-warn">, {copy.now(pair.helperName)}</span>}
                    </span>
                  </span>
                  <input type="checkbox" checked={picked(kid.id)} onChange={() => toggle(kid.id)} className="checkbox" />
                </label>
              </li>
            )
          }}</LongList>
        </ul></Searched>
      )}
      <SaveBar>
        <ErrorNote error={save.error} className="mb-3" />
        {changes.length > 0 && <p className="mb-2 text-center font-bold" role="status">{copy.changes(add.length, remove.length)}.</p>}
        {moving.length > 0 && (
          <div className="mb-3 max-h-36 overflow-y-auto rounded-3xl bg-warn-soft px-4 py-2.5 leading-snug text-warn">
            <p className="font-bold">{copy.movingTitle(moving.length)}</p>
            <ul>{moving.map((kid) => <li key={kid.id}>{copy.moving(kid.name, shepherdOf.get(kid.id)!.helperName)}</li>)}</ul>
          </div>
        )}
        <Button
          className={SAVE_SIZE}
          disabled={changes.length === 0 || save.isPending}
          onClick={() =>
            save.mutate({ add, remove }, {
              onSuccess: () => {
                toast(text.saved)
                leave(back)
              },
            })
          }
        >
          {save.isPending ? text.saving : text.save}
        </Button>
      </SaveBar>
      {question}
    </>
  )
}
