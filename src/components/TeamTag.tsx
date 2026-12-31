import { POPS, TINTS } from '../config/menu'
import type { Membership } from '../domain/helper'
import { text } from '../text/id'
import { serviceLook } from './serviceLook'

/** "Pasukan 1", atau "Koordinator Pasukan 1". */
export const membershipText = ({ team, post }: Membership) => (post ? text.reportPosts.postIn(text.serviceReport.posts[post], team) : team)

/** Warnanya mengikuti ibadah yang dilayani pasukan itu. Pengurusnya lebih tegas daripada anggotanya. */
export function TeamTags({ memberships }: { memberships: Membership[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {memberships.map((item) => {
        const { tint } = serviceLook(item.services[0]?.name ?? '')
        const [soft, onSoft] = TINTS[item.services.length > 0 ? tint : 'blue']
        return (
          <span key={item.team} className="rounded-full px-3 py-1 text-sm leading-snug font-bold" style={{ background: item.post ? POPS[tint] : soft, color: onSoft }}>
            {membershipText(item)}
          </span>
        )
      })}
    </span>
  )
}
