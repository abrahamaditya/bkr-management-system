import { useState, type FormEvent, type ReactNode } from 'react'
import { useToast } from '../components/data'
import { ErrorNote } from '../components/form'
import { MultiSelect } from '../components/picker'
import { Button, Dismiss, Sheet } from '../components/ui'
import type { HelperRecord, ReportPost, ReportPosts as Posts } from '../data/api'
import { useAction } from '../data/provider'
import { useHelpers } from '../data/roster'
import { useReportPosts } from '../data/service-report'
import { calledAs } from '../domain/helper'
import { text } from '../text/id'

const copy = text.reportPosts
const POSTS: ReportPost[] = ['koordinator', 'wakil', 'penggerak']

/** LI-9: tombol untuk menunjuk koordinator, wakil koordinator, dan Penggerak satu ibadah. */
export function AppointButton({ service, className, children }: { service: string; className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [book, helpers] = [useReportPosts().data, useHelpers().data]
  return (
    <>
      <button type="button" disabled={!book || !helpers} onClick={() => setOpen(true)} className={`${className} disabled:opacity-45`}>{children}</button>
      {open && book && helpers && <PostSheet service={service} book={book} helpers={helpers} onClose={() => setOpen(false)} />}
    </>
  )
}

function PostSheet({ service, book, helpers, onClose }: { service: string; book: Posts; helpers: HelperRecord[]; onClose: () => void }) {
  const toast = useToast()
  const team = book.teams.find((item) => item.service === service)?.name
  const posts = book.posts.filter((item) => item.service === service)
  const idsOf = (post: ReportPost) => posts.filter((item) => item.post === post).map((item) => item.helperId)
  const [chosen, setChosen] = useState<Record<ReportPost, string[]>>(() => ({ koordinator: idsOf('koordinator'), wakil: idsOf('wakil'), penggerak: idsOf('penggerak') }))
  const save = useAction((api, next: Record<ReportPost, string[]>) => api.setReportPosts(service, next))
  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    save.mutate(chosen, {
      onSuccess: () => {
        toast(text.saved)
        onClose()
      },
    })
  }
  return (
    <Sheet title={service} onClose={onClose}>
      {team && <p className="mt-1 text-lg text-muted">{team}</p>}
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        {POSTS.map((post) => {
          // Satu kakak satu jabatan di ibadah yang sama, jadi yang sudah dipilih di jabatan lain tidak ditawarkan.
          const elsewhere = new Set(POSTS.filter((other) => other !== post).flatMap((other) => chosen[other]))
          const options = helpers.filter((helper) => (helper.active || chosen[post].includes(helper.id)) && !elsewhere.has(helper.id)).map((helper) => ({ value: helper.id, label: helper.name, called: calledAs(helper) }))
          return (
            <div key={post}>
              <p className="mb-1.5 font-bold">{text.serviceReport.posts[post]}</p>
              <MultiSelect label={text.serviceReport.posts[post]} placeholder={copy.choose} options={options} value={chosen[post]} onChange={(next) => setChosen((now) => ({ ...now, [post]: next }))} />
            </div>
          )
        })}
        <p className="leading-snug text-muted">{copy.rights}</p>
        <ErrorNote error={save.error} />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? text.saving : text.save}</Button>
          <Dismiss onClick={onClose}>{text.cancel}</Dismiss>
        </div>
      </form>
    </Sheet>
  )
}
