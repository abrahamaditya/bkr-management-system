import { Pencil, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Loaded, useToast } from '../components/data'
import { ErrorNote } from '../components/form'
import { Page } from '../components/Page'
import { MultiSelect } from '../components/picker'
import { Button, Sheet } from '../components/ui'
import type { HelperRecord, ReportPost, ReportPosts as Posts } from '../data/api'
import { useAction } from '../data/provider'
import { useHelpers } from '../data/roster'
import { useReportPosts } from '../data/service-report'
import { text } from '../text/id'

const copy = text.reportPosts
const POSTS: ReportPost[] = ['koordinator', 'wakil', 'penggerak']

/** LI-9: koordinator, wakil koordinator, dan Penggerak setiap ibadah. */
export function ReportPosts() {
  const helpers = useHelpers().data
  return (
    <Page title={copy.title}>
      <p className="text-lg leading-snug text-muted">{copy.note}</p>
      <p className="mt-2 mb-4 flex items-start gap-2 rounded-2xl bg-primary-soft px-3 py-2.5 leading-snug font-bold text-primary">
        <ShieldCheck size={20} strokeWidth={2.6} aria-hidden="true" className="mt-px shrink-0" />
        {copy.rights}
      </p>
      <Loaded query={useReportPosts()}>
        {(data) => {
          // Ibadah yang sudah dihapus dari format jadwal tetap terlihat selama masih ada pengurusnya.
          const services = [...new Set([...data.services, ...data.posts.map((item) => item.service)])]
          return services.length === 0 ? (
            <p className="py-10 text-center text-lg font-bold text-muted">{copy.empty}</p>
          ) : (
            <ul className="grid items-start gap-3 sm:grid-cols-2">
              {services.map((service) => <Service key={service} service={service} posts={data.posts.filter((item) => item.service === service)} helpers={helpers} />)}
            </ul>
          )
        }}
      </Loaded>
    </Page>
  )
}

function Service({ service, posts, helpers }: { service: string; posts: Posts['posts']; helpers: HelperRecord[] | undefined }) {
  const [open, setOpen] = useState(false)
  const unreached = posts.filter((item) => !item.reached)
  return (
    <li className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl leading-tight">{service}</h2>
        <button type="button" disabled={!helpers} onClick={() => setOpen(true)} aria-label={copy.setFor(service)} className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-bold text-primary hover:bg-canvas disabled:opacity-45">
          <Pencil size={18} strokeWidth={2.8} aria-hidden="true" />
          {copy.set}
        </button>
      </div>
      <dl className="mt-1 divide-y-2 divide-line">
        {POSTS.map((post) => {
          const names = posts.filter((item) => item.post === post).map((item) => item.name)
          return (
            <div key={post} className="flex justify-between gap-4 py-2 leading-snug">
              <dt className="shrink-0 text-muted">{text.serviceReport.posts[post]}</dt>
              <dd className={`text-right ${names.length > 0 ? 'font-extrabold' : `font-bold ${post === 'koordinator' ? 'text-warn' : 'text-muted'}`}`}>
                {names.length > 0 ? names.map((name) => <span key={name} className="block">{name}</span>) : copy.unset}
              </dd>
            </div>
          )
        })}
      </dl>
      {unreached.length > 0 && (
        <ul className="mt-2 grid gap-1 rounded-2xl bg-warn-soft px-3 py-2 text-[0.95rem] leading-snug font-bold text-warn">
          {unreached.map((item) => (
            <li key={item.helperId} className="flex items-start gap-2">
              <TriangleAlert size={18} strokeWidth={2.6} aria-hidden="true" className="mt-0.5 shrink-0" />
              {copy.noAccount(item.name)}
            </li>
          ))}
        </ul>
      )}
      {open && helpers && <EditSheet service={service} posts={posts} helpers={helpers} onClose={() => setOpen(false)} />}
    </li>
  )
}

function EditSheet({ service, posts, helpers, onClose }: { service: string; posts: Posts['posts']; helpers: HelperRecord[]; onClose: () => void }) {
  const toast = useToast()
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
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        {POSTS.map((post) => {
          // Satu kakak satu jabatan di ibadah yang sama, jadi yang sudah dipilih di jabatan lain tidak ditawarkan.
          const elsewhere = new Set(POSTS.filter((other) => other !== post).flatMap((other) => chosen[other]))
          const options = helpers.filter((helper) => (helper.active || chosen[post].includes(helper.id)) && !elsewhere.has(helper.id)).map((helper) => ({ value: helper.id, label: helper.name }))
          return (
            <div key={post}>
              <p className="mb-1.5 font-bold">{text.serviceReport.posts[post]}</p>
              <MultiSelect label={text.serviceReport.signerPosts[post]} placeholder={copy.choose} options={options} value={chosen[post]} onChange={(next) => setChosen((now) => ({ ...now, [post]: next }))} />
            </div>
          )
        })}
        <ErrorNote error={save.error} />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? text.saving : text.save}</Button>
          <Button tone="plain" onClick={onClose}>{text.cancel}</Button>
        </div>
      </form>
    </Sheet>
  )
}
