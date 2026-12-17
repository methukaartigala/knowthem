import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Page } from '../../components/ui'
import { pickDailyQuestions } from '../../lib/daily'
import { today } from '../../lib/dates'
import { questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { DailyLog } from '../../types'
import { Avatar } from '../friends/Avatar'
import { AnswerForm } from './AnswerForm'

export function Today() {
  const { friends, answers, dailyLogs, settings, put } = useData()
  const date = today()
  const log = dailyLogs.find((l) => l.id === `daily-${date}`)
  const planning = useRef(false)

  const plan = async () => {
    const base: DailyLog = log ?? { id: `daily-${date}`, date, planned: [], entries: [] }
    const picked = pickDailyQuestions({
      friends, answers, logs: dailyLogs, count: settings.dailyQuestionCount, date, alreadyPlanned: base.planned,
    })
    if (picked.length || !log) await put('dailyLog', { ...base, planned: [...base.planned, ...picked] })
  }

  useEffect(() => {
    if (!log && friends.length && !planning.current) {
      planning.current = true
      void plan()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, friends.length])

  if (!friends.length)
    return <Page title="Today"><Card><p>Add a friend first, then come back for today's questions.</p><Link to="/friends/new" className="text-indigo-600">Add a friend</Link></Card></Page>

  const planned = (log?.planned ?? []).filter((p) => friends.some((f) => f.id === p.friendId) && questionById.has(p.questionId))
  const handled = new Set((log?.entries ?? []).map((e) => `${e.friendId}|${e.questionId}`))
  const todo = planned.filter((p) => !handled.has(`${p.friendId}|${p.questionId}`))

  const record = (friendId: string, questionId: string, result: DailyLog['entries'][number]['result']) =>
    put('dailyLog', { ...(log as DailyLog), entries: [...(log?.entries ?? []), { friendId, questionId, result }] })

  return (
    <Page title="Today">
      <p className="mb-4 text-sm text-slate-500">{planned.length - todo.length} of {planned.length} done</p>
      {todo.slice(0, 1).map((p) => {
        const f = friends.find((x) => x.id === p.friendId)!
        const q = questionById.get(p.questionId)!
        return (
          <Card key={p.friendId + p.questionId}>
            <div className="mb-3 flex items-center gap-2">
              <Avatar name={f.name} photo={f.photo} size={36} />
              <span className="font-medium">{f.name}</span>
              <span className="ml-auto text-xs capitalize text-slate-500">{q.category}</span>
            </div>
            <p className="mb-3 text-lg">{q.text}</p>
            <AnswerForm
              question={q}
              onSubmit={async (d) => {
                const now = Date.now()
                await put('answer', { id: crypto.randomUUID(), friendId: f.id, questionId: q.id, ...d, recordedAt: now, lastConfirmedAt: now })
                await record(f.id, q.id, 'answered')
              }}
              extra={<>
                <Button type="button" variant="ghost" onClick={() => record(f.id, q.id, 'skipped')}>Skip</Button>
                <Button type="button" variant="ghost" onClick={() => record(f.id, q.id, 'dont_know')}>I don't know</Button>
              </>}
            />
            {todo.length > 1 && <p className="mt-3 text-xs text-slate-500">{todo.length - 1} more after this</p>}
          </Card>
        )
      })}
      {todo.length === 0 && log && (
        <Card>
          <p className="mb-3">{planned.length ? "That's all for today. Nice work!" : 'No more questions to ask right now.'}</p>
          <Button variant="secondary" onClick={plan}>Give me more</Button>
        </Card>
      )}
    </Page>
  )
}
