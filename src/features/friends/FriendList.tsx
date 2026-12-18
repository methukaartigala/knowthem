import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Lock, Search, Trophy, X } from 'lucide-react'
import { FriendCard } from '../../components/FriendCard'
import { Card, Input, cx } from '../../components/ui'
import { dailyProgress } from '../../lib/daily'
import { nextBirthday, today } from '../../lib/dates'
import { MIN_CHECKED, rankFriends } from '../../lib/knowledge'
import { useData } from '../../store/data'
import { useSession } from '../../store/session'
import { Birthdays } from './Birthdays'

type Sort = 'name' | 'birthday' | 'known'

const sortLabels: Record<Sort, string> = {
  known: 'Ranked by how well you know them',
  name: 'Sorted by name',
  birthday: 'Sorted by next birthday',
}

function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function FriendList() {
  const { friends, answers, comparisons, dailyLogs, settings } = useData()
  const lock = useSession((s) => s.lock)
  const firstName = useSession((s) => s.user?.displayName?.trim().split(/\s+/)[0])
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const [sort, setSort] = useState<Sort>('known')

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    // rankFriends already orders by accuracy, then coverage. Sorting happens here, after decryption: the server never sees names.
    const list = rankFriends(friends, answers, comparisons)
      .filter(({ friend: f }) => !needle || [f.name, f.nickname].some((s) => s?.toLowerCase().includes(needle)))
      .map((r) => ({ ...r, bday: nextBirthday(r.friend.birthday)?.daysAway ?? Infinity }))
    if (sort === 'name') list.sort((a, b) => a.friend.name.localeCompare(b.friend.name))
    if (sort === 'birthday') list.sort((a, b) => a.bday - b.bday || a.friend.name.localeCompare(b.friend.name))
    return list
  }, [friends, answers, comparisons, q, sort])

  const log = dailyLogs.find((l) => l.date === today())
  const progress = dailyProgress(log, friends)
  const total = log ? progress.planned.length : settings.dailyQuestionCount
  const done = log ? progress.done : 0

  return (
    <section className="mx-auto w-full max-w-md px-gutter pt-top pb-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-label text-ink-muted">{greeting()}{firstName ? `, ${firstName}` : ''}</p>
          <h1 className="font-serif text-title">Your people</h1>
        </div>
        <button
          type="button"
          onClick={lock}
          aria-label="Lock now"
          className="press flex size-11 items-center justify-center rounded-pill bg-surface text-ink shadow-card"
        >
          <Lock size={20} />
        </button>
      </header>

      {friends.length === 0 ? (
        <Card className="mt-5 p-6 text-center">
          <h2 className="font-serif text-title">Start with one person</h2>
          <p className="mt-2 mb-5 text-ink-muted">
            Add a friend and KnowThem will ask you a few questions about them each day.
          </p>
          <Link to="/friends/new" className="press flex h-13 items-center justify-center rounded-md bg-primary text-body font-semibold text-on-primary">
            Add your first friend
          </Link>
        </Card>
      ) : (
        <>
          <Link to="/today" className="press mt-5 flex items-center gap-3.5 rounded-md bg-primary p-4.5 text-on-primary">
            <span className="min-w-0 flex-1">
              <span className="block text-caption text-primary-soft">TODAY</span>
              <span className="mt-1 block text-heading">
                {total === 0 ? 'No questions right now' : `${total} question${total === 1 ? '' : 's'} about your friends`}
              </span>
              {total > 0 && (
                <span className="mt-1 flex items-center gap-1.5">
                  {Array.from({ length: Math.min(total, 10) }, (_, i) => (
                    <span key={i} className={cx('size-2 rounded-pill', i < done ? 'bg-white' : 'bg-primary-dark')} />
                  ))}
                  <span className="ml-0.5 text-caption">{done} of {total} done</span>
                </span>
              )}
            </span>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-surface text-primary">
              <ChevronRight size={22} aria-hidden />
            </span>
          </Link>

          <div className="mt-4"><Birthdays friends={friends} /></div>

          <div className="mt-5.5 flex items-center justify-between gap-2">
            <label className="min-w-0">
              <span className="sr-only">Sort by</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="max-w-full appearance-none truncate bg-transparent text-label text-ink-muted outline-none"
              >
                {(Object.keys(sortLabels) as Sort[]).map((s) => <option key={s} value={s}>{sortLabels[s]}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-4">
              <Link to="/ranking" aria-label="Ranking" className="-m-2.5 mr-0 flex size-10 items-center justify-center text-ink-muted">
                <Trophy size={20} />
              </Link>
              <button
                type="button"
                aria-label={searching ? 'Close search' : 'Search'}
                aria-expanded={searching}
                onClick={() => { setSearching(!searching); setQ('') }}
                className="-m-2.5 flex size-10 items-center justify-center text-ink-muted"
              >
                {searching ? <X size={20} /> : <Search size={20} />}
              </button>
            </div>
          </div>
          {searching && (
            <Input
              type="search"
              autoFocus
              placeholder="Search by name or nickname"
              aria-label="Search friends"
              className="mt-3"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          )}

          <ul className="mt-3 space-y-2.5">
            {rows.map(({ friend: f, k }) => (
              <li key={f.id}>
                {k.accuracy !== null
                  ? <FriendCard friend={f} value={k.accuracy} label="accuracy" />
                  : <FriendCard friend={f} value={k.coverage.ratio} label="covered" />}
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="mt-3 text-ink-muted">No one matches “{q}”.</p>}
          {rows.length > 0 && (
            <p className="mt-4 text-caption text-ink-faint">
              The bar is your guess accuracy once {MIN_CHECKED} guesses have been checked by a quiz, and until then how many of the{' '}
              {rows[0]!.k.coverage.categoriesTotal} question categories have an answer. <Link to="/ranking" className="text-primary-dark">How it works</Link>
            </p>
          )}
        </>
      )}
    </section>
  )
}
