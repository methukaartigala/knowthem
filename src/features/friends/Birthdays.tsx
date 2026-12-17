import { Link } from 'react-router-dom'
import { Card } from '../../components/ui'
import { nextBirthday } from '../../lib/dates'
import type { Friend } from '../../types'

export function upcomingBirthdays(friends: Friend[], withinDays = 60, now = new Date()) {
  return friends
    .map((f) => ({ friend: f, next: nextBirthday(f.birthday, now) }))
    .filter((x): x is { friend: Friend; next: NonNullable<typeof x.next> } => !!x.next && x.next.daysAway <= withinDays)
    .sort((a, b) => a.next.daysAway - b.next.daysAway)
}

export function Birthdays({ friends }: { friends: Friend[] }) {
  const list = upcomingBirthdays(friends).slice(0, 5)
  if (!list.length) return null
  return (
    <Card className="mb-4">
      <h2 className="mb-2 text-sm font-semibold">Upcoming birthdays</h2>
      <ul className="space-y-1">
        {list.map(({ friend, next }) => (
          <li key={friend.id} className="flex justify-between text-sm">
            <Link to={`/friends/${friend.id}`} className="text-indigo-600 dark:text-indigo-300">{friend.name}</Link>
            <span className="text-slate-500">
              {next.daysAway === 0 ? 'Today 🎂' : next.daysAway === 1 ? 'Tomorrow' : `in ${next.daysAway} days`}
              {next.turning ? ` · turns ${next.turning}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
