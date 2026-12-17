import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Input, Page } from '../../components/ui'
import { nextBirthday } from '../../lib/dates'
import { coverage } from '../../lib/knowledge'
import { useData } from '../../store/data'
import { Avatar } from './Avatar'
import { Birthdays } from './Birthdays'

type Sort = 'name' | 'birthday' | 'known'

export function FriendList() {
  const { friends, answers } = useData()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('name')

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = friends
      .filter((f) => !needle || [f.name, f.nickname].some((s) => s?.toLowerCase().includes(needle)))
      .map((f) => ({ f, cov: coverage(f.id, answers), bday: nextBirthday(f.birthday)?.daysAway ?? Infinity }))
    // Sorting happens here, after decryption — the server never sees names.
    list.sort((a, b) =>
      sort === 'name' ? a.f.name.localeCompare(b.f.name)
      : sort === 'birthday' ? a.bday - b.bday || a.f.name.localeCompare(b.f.name)
      : b.cov.ratio - a.cov.ratio || b.cov.answered - a.cov.answered || a.f.name.localeCompare(b.f.name))
    return list
  }, [friends, answers, q, sort])

  return (
    <Page title="Friends" actions={<Link to="/friends/new"><Button>Add friend</Button></Link>}>
      <Birthdays friends={friends} />
      {friends.length > 0 && (
        <div className="mb-4 flex gap-2">
          <Input type="search" placeholder="Search" aria-label="Search friends" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-800">
            <option value="name">Name</option>
            <option value="birthday">Next birthday</option>
            <option value="known">How well I know them</option>
          </select>
        </div>
      )}
      {friends.length === 0 && (
        <Card><p>No friends yet. Add someone to get started — your daily questions will appear once you do.</p></Card>
      )}
      <ul className="space-y-2">
        {rows.map(({ f, cov }) => (
          <li key={f.id}>
            <Link to={`/friends/${f.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
              <Avatar name={f.name} photo={f.photo} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="block text-xs text-slate-500">
                  {cov.answered} answers · {cov.categoriesCovered}/{cov.categoriesTotal} categories
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {friends.length > 0 && rows.length === 0 && <p className="text-slate-500">No one matches “{q}”.</p>}
    </Page>
  )
}
