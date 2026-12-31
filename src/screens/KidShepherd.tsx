import { useState } from 'react'
import { Loaded, useToast } from '../components/data'
import { ErrorNote, Field } from '../components/form'
import { Select } from '../components/picker'
import { Button, Dismiss, QUIET, Sheet } from '../components/ui'
import type { Shepherd } from '../data/api'
import { useShepherds } from '../data/flock'
import { useAction } from '../data/provider'
import { useHelpers } from '../data/roster'
import { calledAs } from '../domain/helper'
import { text } from '../text/id'
import { KidShepherdHistory } from './ShepherdHistory'

const copy = text.flock

/** GB-2 dan GB-3: hanya tampil untuk superadmin. */
export function KidShepherd({ kid }: { kid: { id: string; name: string } }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label={copy.shepherd} className="card p-5 sm:p-6">
      <h2 className="text-lg">{copy.shepherd}</h2>
      <Loaded query={useShepherds()}>
        {(pairs) => {
          const current = pairs.find((pair) => pair.kidId === kid.id) ?? null
          return (
            <>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className={`min-w-0 text-lg leading-snug font-bold wrap-break-word ${current ? '' : 'text-warn'}`}>{current?.helperName ?? copy.noShepherd}</p>
                <button type="button" className={`${QUIET} shrink-0`} onClick={() => setOpen(true)}>{current ? copy.change : copy.pick}</button>
              </div>
              {open && <Picker kid={kid} current={current} onClose={() => setOpen(false)} />}
            </>
          )
        }}
      </Loaded>
      <KidShepherdHistory kidId={kid.id} />
    </section>
  )
}

function Picker({ kid, current, onClose }: { kid: { id: string; name: string }; current: Shepherd | null; onClose: () => void }) {
  const toast = useToast()
  const [chosen, setChosen] = useState(current?.helperId ?? '')
  const save = useAction((api, helperId: string) =>
    helperId ? api.changeFlock(helperId, [kid.id], []) : api.changeFlock(current!.helperId, [], [kid.id]),
  )
  return (
    <Sheet title={copy.pickFor(kid.name)} onClose={onClose}>
      <Loaded query={useHelpers()}>
        {(helpers) => (
          <div className="mt-4">
            <Field label={copy.columns.helper}>
              {(props) => (
                <Select
                  {...props}
                  label={copy.columns.helper}
                  options={[{ value: '', label: copy.noShepherd }, ...helpers.map((helper) => ({ value: helper.id, label: helper.name, called: calledAs(helper), hint: helper.active ? undefined : text.helpers.inactive }))]}
                  value={chosen}
                  onChange={setChosen}
                />
              )}
            </Field>
          </div>
        )}
      </Loaded>
      <ErrorNote error={save.error} className="mt-4" />
      <div className="mt-6 grid gap-3">
        <Button
          disabled={save.isPending || chosen === (current?.helperId ?? '')}
          onClick={() =>
            save.mutate(chosen, {
              onSuccess: () => {
                toast(text.saved)
                onClose()
              },
            })
          }
        >
          {save.isPending ? text.saving : text.save}
        </Button>
        <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
      </div>
    </Sheet>
  )
}
