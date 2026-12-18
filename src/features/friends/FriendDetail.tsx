import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, Send } from 'lucide-react'
import { Avatar } from '../../components/Avatar'
import { Button, Chip, Page, ProgressTrack, Screen, Segmented, TopBar } from '../../components/ui'
import { Explainer } from '../score/Explainer'
import { formatBirthday, nextBirthday, parseBirthday } from '../../lib/dates'
import { MIN_CHECKED, categoryCoverage, knowledge } from '../../lib/knowledge'
import { daysLeft, quizStatus } from '../quiz/service'
import { useData } from '../../store/data'
import { MemoryList } from '../memories/MemoryList'
import { AnswersView } from '../questions/AnswersView'

type Tab = 'answers' | 'memories' | 'details'

const barColors = ['bg-primary', 'bg-sage', 'bg-lavender', 'bg-honey']

export function FriendDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const friend = useData((s) => s.friends.find((f) => f.id === id))
  const answers = useData((s) => s.answers)
  const comparisons = useData((s) => s.comparisons)
  const quizzes = useData((s) => s.quizzes)
  const removeFriend = useData((s) => s.removeFriend)
  const [tab, setTab] = useState<Tab>('answers')

  if (!friend) return <Page title="Not found"><Link to="/" className="text-label text-primary-dark">Back to friends</Link></Page>
  const k = knowledge(friend.id, answers, comparisons)
  const cov = k.coverage
  const first = friend.name.trim().split(/\s+/)[0] ?? friend.name
  // Top 4 categories by number of answers, so the bars show what I actually know.
  const cats = categoryCoverage(friend.id, answers)
    .filter((c) => c.answered > 0)
    .sort((a, b) => b.answered - a.answered)
    .slice(0, 4)
  const bday = parseBirthday(friend.birthday)
  const next = nextBirthday(friend.birthday)
  const added = new Date(friend.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <Screen>
      <TopBar
        onBack={() => nav('/')}
        backLabel="Back to friends"
        right={<Link to={`/friends/${friend.id}/edit`} className="text-label text-primary-dark">Edit</Link>}
      />

      <div className="mt-2 flex flex-col items-center text-center">
        <Avatar id={friend.id} name={friend.name} photo={friend.photo} size={96} ring />
        <h1 className="mt-1.5 font-serif text-title">{friend.name}</h1>
        <p className="mt-1.5 text-ink-muted">
          {friend.nickname && <>“{friend.nickname}” · </>}added {added}
        </p>
        {(bday || friend.howWeMet) && (
          <div className="mt-1.5 flex max-w-full flex-wrap justify-center gap-2">
            {bday && next && (
              <Chip tone="honey">
                {new Date(2000, bday.month - 1, bday.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                {next.turning ? ` · turns ${next.turning}` : ''}
              </Chip>
            )}
            {friend.howWeMet && <Chip tone="sage" className="max-w-60 truncate">Met: {friend.howWeMet}</Chip>}
          </div>
        )}
      </div>

      <section className="mt-4.5 rounded-md bg-surface p-4 shadow-card" aria-labelledby="known-title">
        <h2 id="known-title" className="text-heading">How well you know {first}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="font-serif text-title text-primary" data-testid="accuracy">{k.accuracy === null ? '–' : `${Math.round(k.accuracy * 100)}%`}</p>
            <p className="text-caption text-ink-muted">
              {k.accuracy === null ? `Guess accuracy · ${k.checked} of ${MIN_CHECKED} guesses checked` : `Guess accuracy · ${k.checked} checked`}
            </p>
          </div>
          <div>
            <p className="font-serif text-title text-ink" data-testid="coverage">{cov.categoriesCovered}/{cov.categoriesTotal}</p>
            <p className="text-caption text-ink-muted">Categories covered</p>
          </div>
        </div>
        {k.pending > 0 && <p className="mt-2 text-caption text-primary-dark">{k.pending} comparison{k.pending === 1 ? '' : 's'} waiting for you to mark.</p>}
        {cats.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-x-2.5 gap-y-2.5">
            {cats.map((c, i) => (
              <div key={c.category}>
                <p className="mb-1.5 text-caption text-ink-muted capitalize">{c.category} · {c.answered}</p>
                <ProgressTrack value={c.ratio} fill={barColors[i % barColors.length]} />
              </div>
            ))}
          </div>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-caption text-primary-dark">How is this worked out?</summary>
          <Explainer className="mt-2" />
        </details>
      </section>

      <section aria-label="Quizzes" className="mt-3 space-y-2">
        {quizzes.filter((q) => q.friendId === friend.id).sort((a, b) => b.createdAt - a.createdAt).map((q) => {
          const st = quizStatus(q)
          return (
            <Link key={q.id} to={`/quizzes/${q.id}`} className="press flex items-center gap-3 rounded-sm bg-surface p-3.5 shadow-card">
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">Quiz · {q.questionIds.length} questions</span>
                <span className="block text-caption text-ink-muted">
                  {st === 'open' ? `Open, ${daysLeft(q)} day${daysLeft(q) === 1 ? '' : 's'} left` : st === 'closed' ? 'Closed' : 'Expired'}
                </span>
              </span>
              <ChevronRight size={20} className="text-ink-faint" aria-hidden />
            </Link>
          )
        })}
        <Link to={`/friends/${friend.id}/quiz/new`} className="press flex h-13 items-center justify-center gap-2.5 rounded-md bg-primary-soft text-body font-semibold text-primary-dark">
          <Send size={20} aria-hidden /> Send {first} a quiz
        </Link>
      </section>

      <div className="mt-4.5">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[{ value: 'answers', label: 'Answers' }, { value: 'memories', label: 'Memories' }, { value: 'details', label: 'Details' }]}
        />
      </div>

      <div className="mt-3">
        {tab === 'answers' && <AnswersView friendId={friend.id} />}
        {tab === 'memories' && <MemoryList friendId={friend.id} />}
        {tab === 'details' && (
          <div className="space-y-3">
            <dl className="rounded-sm bg-surface p-3.5 shadow-card">
              {[
                ['Name', friend.name],
                ['Nickname', friend.nickname],
                ['Birthday', formatBirthday(friend.birthday)],
                ['How you met', friend.howWeMet],
                ...friend.customFields.map((f) => [f.label, f.value] as const),
              ].filter(([, v]) => v).map(([k, v], i) => (
                <div key={i} className="border-b border-border py-2.5 first:pt-0 last:border-0 last:pb-0">
                  <dt className="text-caption text-ink-muted">{k}</dt>
                  <dd className="text-body font-semibold whitespace-pre-wrap">{v}</dd>
                </div>
              ))}
            </dl>
            <Button variant="ghost" className="text-primary-dark!" onClick={async () => {
              if (confirm(`Delete ${friend.name} and all their answers and memories? This can't be undone.`)) {
                await removeFriend(friend.id)
                nav('/', { replace: true })
              }
            }}>Delete friend</Button>
          </div>
        )}
      </div>
    </Screen>
  )
}
