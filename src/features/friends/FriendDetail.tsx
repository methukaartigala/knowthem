import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Page } from '../../components/ui'
import { formatBirthday } from '../../lib/dates'
import { coverage } from '../../lib/knowledge'
import { useData } from '../../store/data'
import { MemoryList } from '../memories/MemoryList'
import { AnswersView } from '../questions/AnswersView'
import { Avatar } from './Avatar'

export function FriendDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const friend = useData((s) => s.friends.find((f) => f.id === id))
  const answers = useData((s) => s.answers)
  const removeFriend = useData((s) => s.removeFriend)
  const [tab, setTab] = useState<'answers' | 'memories'>('answers')

  if (!friend) return <Page title="Not found"><Link to="/" className="text-indigo-600">Back to friends</Link></Page>
  const cov = coverage(friend.id, answers)

  return (
    <Page title={friend.name} actions={<Link to={`/friends/${friend.id}/edit`}><Button variant="secondary">Edit</Button></Link>}>
      <div className="mb-4 flex items-center gap-4">
        <Avatar name={friend.name} photo={friend.photo} size={80} />
        <div className="text-sm">
          {friend.nickname && <p>Goes by “{friend.nickname}”</p>}
          {friend.birthday && <p>Birthday: {formatBirthday(friend.birthday)}</p>}
          {friend.howWeMet && <p>Met: {friend.howWeMet}</p>}
          <p className="text-slate-500">{cov.answered} answers · {cov.categoriesCovered}/{cov.categoriesTotal} categories covered</p>
        </div>
      </div>
      {friend.customFields.length > 0 && (
        <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
          {friend.customFields.map((f, i) => (<div key={i} className="contents"><dt className="text-slate-500">{f.label}</dt><dd>{f.value}</dd></div>))}
        </dl>
      )}
      <div role="tablist" className="mb-4 flex border-b border-slate-200 dark:border-slate-700">
        {(['answers', 'memories'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`flex-1 py-2 capitalize ${tab === t ? 'border-b-2 border-indigo-600 font-semibold' : 'text-slate-500'}`}>{t}</button>
        ))}
      </div>
      {tab === 'answers' ? <AnswersView friendId={friend.id} /> : <MemoryList friendId={friend.id} />}
      <div className="mt-10">
        <Button variant="danger" onClick={async () => {
          if (confirm(`Delete ${friend.name} and all their answers and memories? This can't be undone.`)) {
            await removeFriend(friend.id)
            nav('/', { replace: true })
          }
        }}>Delete friend</Button>
      </div>
    </Page>
  )
}
