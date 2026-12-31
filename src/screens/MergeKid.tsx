import { useQuery } from '@tanstack/react-query'
import { ArrowDownUp } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useSession } from '../auth/session'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, FormPage, SaveBar, SearchField, useBack } from '../components/form'
import { Highlight, Searched } from '../components/Highlight'
import { RowArrow } from '../components/rows'
import { Avatar, Button, Dismiss, QUIET } from '../components/ui'
import { branch } from '../config/current'
import type { KidSummary, MergePlan } from '../data/api'
import { useAction, useData, useKids } from '../data/provider'
import { ageOn } from '../domain/age'
import { byName, matchesSearch, similarKids } from '../domain/kid'
import { ageText, text } from '../text/id'
import { MissingKid } from './KidProfile'

export function MergeKid() {
  const { kidId = '' } = useParams()
  const { role } = useSession()
  const { scope } = useData()
  const query = useKids(scope)
  if (role !== 'superadmin') return <Navigate to={`/anak/${kidId}`} replace />
  return (
    <Loaded page query={query}>
      {(kids) => {
        const kid = kids.find((item) => item.id === kidId)
        return kid ? (
          <FormPage title={text.merge.title} fallback={`/anak/${kidId}`}>
            <Choose kid={kid} kids={kids} />
          </FormPage>
        ) : (
          <MissingKid />
        )
      }}
    </Loaded>
  )
}

function KidLine({ kid }: { kid: KidSummary }) {
  const { today } = useData()
  return (
    <>
      <Avatar id={kid.id} name={kid.name} />
      <span className="min-w-0 flex-1">
        <span className="block row-title"><Highlight>{kid.name}</Highlight></span>
        <span className="block truncate text-[0.95rem] text-muted">
          <Highlight>{kid.id}</Highlight>, {ageText(ageOn(kid.birthDate, today))}
        </span>
      </span>
    </>
  )
}

function Choose({ kid, kids }: { kid: KidSummary; kids: KidSummary[] }) {
  const [pair, setPair] = useState<{ keep: KidSummary; remove: KidSummary } | null>(null)
  const [query, setQuery] = useState('')
  const search = useDeferredValue(query)
  if (pair) return <Preview {...pair} onSwap={() => setPair({ keep: pair.remove, remove: pair.keep })} onBack={() => setPair(null)} />

  const shown = search.trim()
    ? kids.filter((item) => item.id !== kid.id && matchesSearch(item, search)).sort(byName).slice(0, 30)
    : similarKids(kid.name, kids, kid.id)
  return (
    <div className="space-y-4">
      <p className="font-bold">{text.merge.pick(kid.name)}</p>
      <SearchField label={text.kids.searchLabel} value={query} onChange={setQuery} />
      {!search.trim() && shown.length > 0 && <h2 className="-mb-2 text-base text-muted">{text.merge.similar}</h2>}
      {shown.length === 0 ? (
        <p className="py-8 text-center font-bold text-muted">{search.trim() ? text.kids.empty : text.merge.noSimilar}</p>
      ) : (
        <Searched query={search}><ul className="card divide-y divide-line overflow-hidden">
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setPair({ keep: kid, remove: item })}
                className="flex min-h-18 w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-canvas"
              >
                <KidLine kid={item} />
                <RowArrow />
              </button>
            </li>
          ))}
        </ul></Searched>
      )}
    </div>
  )
}

function Preview({ keep, remove, onSwap, onBack }: { keep: KidSummary; remove: KidSummary; onSwap: () => void; onBack: () => void }) {
  const { kidId } = useParams()
  const { api } = useData()
  const navigate = useNavigate()
  const back = useBack(`/anak/${kidId}`)
  const toast = useToast()
  const plan = useQuery({ queryKey: ['merge', keep.id, remove.id], queryFn: () => api.mergePreview(keep.id, remove.id), staleTime: 0 })
  const merge = useAction((client, current: MergePlan) => client.merge(keep.id, remove.id, current), () => remove.id)
  return (
    <div>
      <div className="card p-4">
        <h2 className="mb-2 text-base text-success">{text.merge.keep}</h2>
        <div className="flex items-center gap-3"><KidLine kid={keep} /></div>
        <div className="my-3 flex justify-end border-t border-line pt-1">
          <button type="button" className={QUIET} onClick={onSwap}>
            <ArrowDownUp size={20} strokeWidth={2.6} aria-hidden="true" />
            {text.merge.swap}
          </button>
        </div>
        <h2 className="mb-2 text-base text-danger">{text.merge.remove}</h2>
        <div className="flex items-center gap-3"><KidLine kid={remove} /></div>
      </div>
      <Loaded query={plan}>
        {(current) => (
          <>
            <section className="card mt-4 p-5 sm:p-6">
              <h2 className="text-lg">{text.merge.effects}</h2>
              <ul className="mt-1 list-disc space-y-1 pl-5 leading-snug marker:text-muted">
                <li>{text.merge.moved(current.moved, current.before + current.moved)}</li>
                {current.duplicate > 0 && <li>{text.merge.duplicate(current.duplicate)}</li>}
                {current.filled.length > 0 && <li>{text.merge.filled(current.filled.map((name) => text.merge.columns[name]).join(', '))}</li>}
                <li>{text.merge.name(keep.name)}</li>
                {branch.features.cards && <li>{text.merge.card(remove.id)}</li>}
                <li>{text.merge.final}</li>
              </ul>
            </section>
            <SaveBar>
              {current.hasPoints && <p className="mb-3 rounded-3xl bg-warn-soft px-4 py-3 font-bold text-warn">{text.errors.gabung_punya_poin}</p>}
              <ErrorNote error={merge.error} className="mb-3" />
              <div className="grid grid-cols-[auto_1fr] gap-3">
                <Dismiss onClick={onBack}>{text.cancel}</Dismiss>
                <Button
                  tone="danger"
                  disabled={current.hasPoints || merge.isPending}
                  onClick={() =>
                    merge.mutate(current, {
                      onSuccess: () => {
                        toast(text.merge.done)
                        if (keep.id === kidId) back()
                        else navigate(`/anak/${keep.id}`, { replace: true })
                      },
                    })
                  }
                >
                  {merge.isPending ? text.saving : text.merge.yes}
                </Button>
              </div>
            </SaveBar>
          </>
        )}
      </Loaded>
    </div>
  )
}
