import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '../../components/Avatar'
import { Card, ProgressTrack, Screen, TopBar } from '../../components/ui'
import { MIN_CHECKED, rankFriends } from '../../lib/knowledge'
import { useData } from '../../store/data'
import { Explainer } from './Explainer'

export function Ranking() {
  const nav = useNavigate()
  const { friends, answers, comparisons } = useData()
  const rows = useMemo(() => rankFriends(friends, answers, comparisons), [friends, answers, comparisons])
  const ranked = rows.filter((r) => r.k.accuracy !== null)
  const rest = rows.filter((r) => r.k.accuracy === null)

  return (
    <Screen>
      <TopBar onBack={() => nav('/')} backLabel="Back to friends" />
      <h1 className="mt-5 font-serif text-title">How well you know them</h1>
      <Card className="mt-4"><Explainer /></Card>

      {friends.length === 0 && <p className="mt-6 text-ink-muted">Add some friends first.</p>}

      {ranked.length > 0 && (
        <section aria-label="Ranked" className="mt-5">
          <h2 className="mb-2 text-heading">Ranked by guess accuracy</h2>
          <ol className="space-y-2.5">
            {ranked.map(({ friend, k }, i) => (
              <li key={friend.id}>
                <Link to={`/friends/${friend.id}`} className="press flex items-center gap-3 rounded-md bg-surface p-3.5 shadow-card">
                  <span className="w-5 text-center font-serif text-title text-ink-faint">{i + 1}</span>
                  <Avatar id={friend.id} name={friend.name} photo={friend.photo} size={44} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-heading">{friend.name}</span>
                      <span className="font-serif text-title text-primary">{Math.round(k.accuracy! * 100)}%</span>
                    </span>
                    <ProgressTrack value={k.accuracy!} />
                    <span className="text-caption text-ink-muted">
                      {k.checked} checked: {k.right} right · {k.partly} partly · {k.wrong} wrong
                    </span>
                    <span className="text-caption text-ink-muted">
                      Covers {k.coverage.categoriesCovered} of {k.coverage.categoriesTotal} categories{k.pending > 0 && ` · ${k.pending} to mark`}
                    </span>
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-ink-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {rest.length > 0 && (
        <section aria-label="Not ranked yet" className="mt-5">
          <h2 className="mb-1 text-heading">Not ranked yet</h2>
          <p className="mb-2 text-label font-normal text-ink-muted">Needs {MIN_CHECKED} checked guesses. Send a quiz to get there.</p>
          <ul className="space-y-2.5">
            {rest.map(({ friend, k }) => (
              <li key={friend.id}>
                <Link to={`/friends/${friend.id}`} className="press flex items-center gap-3 rounded-md bg-surface p-3.5 shadow-card">
                  <Avatar id={friend.id} name={friend.name} photo={friend.photo} size={44} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-heading">{friend.name}</span>
                    <ProgressTrack value={k.coverage.ratio} fill="bg-ink-faint" />
                    <span className="text-caption text-ink-muted">
                      Covers {k.coverage.categoriesCovered} of {k.coverage.categoriesTotal} categories · {k.checked} of {MIN_CHECKED} guesses checked
                    </span>
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-ink-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Screen>
  )
}
