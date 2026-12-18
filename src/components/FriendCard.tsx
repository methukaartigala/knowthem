import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Friend } from '../types'
import { Avatar } from './Avatar'
import { ProgressTrack } from './ui'

/** Row on the friend list. The bar is my guess accuracy once there is one, otherwise how many categories are covered. */
export function FriendCard({ friend, value, label }: { friend: Friend; value: number; label: string }) {
  const pct = Math.round(value * 100)
  return (
    <Link
      to={`/friends/${friend.id}`}
      className="press flex items-center gap-3.5 rounded-md bg-surface p-3.5 shadow-card"
    >
      <Avatar id={friend.id} name={friend.name} photo={friend.photo} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate text-heading">{friend.name}</span>
        <span className="flex items-center gap-2">
          <ProgressTrack value={value} className="flex-1" />
          <span className="text-caption whitespace-nowrap text-ink-muted">{pct}% {label}</span>
        </span>
      </span>
      <ChevronRight size={24} className="shrink-0 text-ink-faint" aria-hidden />
    </Link>
  )
}
