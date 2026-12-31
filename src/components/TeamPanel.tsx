import type { ReactNode } from 'react'
import type { ReportPosts } from '../data/api'
import { dotted } from '../domain/time'
import { text } from '../text/id'
import { ServicePanel } from './ServicePanel'

const POSTS = ['koordinator', 'wakil', 'penggerak'] as const

/** PB-7: satu pasukan, ibadah yang dilayaninya, dan pengurusnya. posts: hanya milik ibadah itu. */
export function TeamPanel({ service, team, posts, children }: { service: string; team: ReportPosts['teams'][number] | undefined; posts: ReportPosts['posts']; children?: ReactNode }) {
  const unreached = posts.filter((item) => !item.reached).map((item) => item.name)
  return (
    <ServicePanel
      name={service}
      className="h-full grid-rows-[auto_minmax(0,1fr)]"
      head={
        <>
          <h2 className="text-xl leading-tight">{team?.name ?? service}</h2>
          <p className="mt-1 text-[0.95rem] leading-snug">{team ? text.helpers.teamAt(service, dotted(team.time)) : text.reportPosts.noTeam}</p>
        </>
      }
    >
      <div className="paper h-full rounded-[1.25rem] bg-sheet p-4 leading-snug sm:p-5">
        <dl className="grid gap-2.5">
          {POSTS.map((post) => {
            const names = posts.filter((item) => item.post === post).map((item) => item.name)
            return (
              <div key={post} className="flex gap-3">
                <dt className="w-24 shrink-0 text-[0.95rem] text-muted sm:w-36">{text.serviceReport.posts[post]}</dt>
                <dd className={`min-w-0 ${names.length > 0 ? 'font-bold' : post === 'koordinator' ? 'font-bold text-warn' : 'text-muted'}`}>{names.join(', ') || text.helpers.noLeader}</dd>
              </div>
            )
          })}
        </dl>
        {children && unreached.length > 0 && <p className="mt-3 text-[0.95rem] font-bold text-warn">{text.reportPosts.noAccount(unreached.join(', '))}</p>}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </ServicePanel>
  )
}
