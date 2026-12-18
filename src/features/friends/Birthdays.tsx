import { Cake } from 'lucide-react'
import { Link } from 'react-router-dom'
import { nextBirthday } from '../../lib/dates'
import type { Friend } from '../../types'

export function upcomingBirthdays(friends: Friend[], withinDays = 60, now = new Date()) {
  return friends
    .map((f) => ({ friend: f, next: nextBirthday(f.birthday, now) }))
    .filter((x): x is { friend: Friend; next: NonNullable<typeof x.next> } => !!x.next && x.next.daysAway <= withinDays)
    .sort((a, b) => a.next.daysAway - b.next.daysAway)
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/** Honey strip for the soonest birthday in the next 14 days (and a count if there are more). */
export function Birthdays({ friends }: { friends: Friend[] }) {
  const list = upcomingBirthdays(friends, 14)
  const first = list[0]
  if (!first) return null
  const { friend, next } = first
  const when = next.daysAway === 0 ? 'is today' : next.daysAway === 1 ? 'is tomorrow' : `is in ${next.daysAway} days`
  return (
    <Link to={`/friends/${friend.id}`} className="press flex items-center gap-3 rounded-md bg-honey-soft px-3.5 py-3">
      <Cake size={22} className="shrink-0 text-honey" aria-hidden />
      <span className="min-w-0 flex-1 text-body font-semibold">
        {firstName(friend.name)}’s birthday {when}
        {list.length > 1 && <span className="block text-caption text-ink-muted">+{list.length - 1} more in the next 2 weeks</span>}
      </span>
      <span className="shrink-0 text-label text-honey">
        {next.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
      </span>
    </Link>
  )
}
