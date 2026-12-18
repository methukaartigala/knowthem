import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Friend } from '../types'
import { Avatar } from './Avatar'
import { ProgressTrack } from './ui'

/** Row on the friend list. The bar shows how well I know them (coverage now, accuracy after Phase 2). */
export function FriendCard({ friend, known }: { friend: Friend; known: number }) {
  const pct = Math.round(known * 100)
  return (
    <Link
      to={`/friends/${friend.id}`}
      className="press flex items-center gap-3.5 rounded-md bg-surface p-3.5 shadow-card"
    >
      <Avatar id={friend.id} name={friend.name} photo={friend.photo} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate text-heading">{friend.name}</span>
        <span className="flex items-center gap-2">
          <ProgressTrack value={known} className="flex-1" />
          <span className="text-caption whitespace-nowrap text-ink-muted">{pct}% known</span>
        </span>
      </span>
      <ChevronRight size={24} className="shrink-0 text-ink-faint" aria-hidden />
    </Link>
  )
}
