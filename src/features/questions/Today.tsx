import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Sparkle } from 'lucide-react'
import { Avatar } from '../../components/Avatar'
import { BottomActions, Button, Chip, IconBadge, Screen, TopBar, cx } from '../../components/ui'
import { dailyProgress, pickDailyQuestions } from '../../lib/daily'
import { today } from '../../lib/dates'
import { questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { DailyLog } from '../../types'
import { AnswerForm } from './AnswerForm'

export function Today() {
  const { friends, answers, dailyLogs, settings, put } = useData()
  const nav = useNavigate()
  const date = today()
  const log = dailyLogs.find((l) => l.date === date)
  const planning = useRef(false)

  const plan = async () => {
    const base: DailyLog = log ?? { id: crypto.randomUUID(), date, planned: [], entries: [] }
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

  const close = () => nav('/')

  if (!friends.length)
    return (
      <Screen>
        <TopBar onBack={close} back="close" backLabel="Close" />
        <div className="mt-16 flex flex-col items-center text-center">
          <IconBadge round><Sparkle size={36} /></IconBadge>
          <h1 className="mt-6 font-serif text-title">No questions yet</h1>
          <p className="mt-2 text-ink-muted">Add a friend first, then come back for today's questions.</p>
        </div>
        <BottomActions>
          <Link to="/friends/new" className="press flex h-13 items-center justify-center rounded-md bg-primary text-body font-semibold text-on-primary">
            Add a friend
          </Link>
        </BottomActions>
      </Screen>
    )

  const { planned, todo, done } = dailyProgress(log, friends)

  const record = (friendId: string, questionId: string, result: DailyLog['entries'][number]['result']) =>
    put('dailyLog', { ...(log as DailyLog), entries: [...(log?.entries ?? []), { friendId, questionId, result }] })

  const current = todo[0]
  const f = current && friends.find((x) => x.id === current.friendId)!
  const q = current && questionById.get(current.questionId)!

  return (
    <Screen>
      <TopBar
        onBack={close}
        back="close"
        backLabel="Close"
        right={planned.length > 0 && <span className="text-label text-ink-muted" aria-hidden>{Math.min(done + 1, planned.length)}/{planned.length}</span>}
      >
        {planned.length > 0 && (
          <div className="ml-2.5 flex gap-1.5" aria-hidden>
            {planned.map((_, i) => (
              <span key={i} className={cx('h-1.5 flex-1 rounded-pill transition-colors', i < done ? 'bg-primary' : i === done ? 'bg-primary-soft' : 'bg-surface-warm')} />
            ))}
          </div>
        )}
      </TopBar>
      <p className="sr-only" role="status">{done} of {planned.length} done</p>

      {f && q && current ? (
        <>
          <div className="mt-7 flex items-center gap-2.5">
            <Avatar id={f.id} name={f.name} photo={f.photo} size={40} />
            <div>
              <p className="text-caption text-ink-muted">About</p>
              <p className="text-body font-semibold">{f.name}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-1 flex-col">
            <AnswerForm
              key={f.id + q.id}
              variant="daily"
              question={q}
              submitLabel="Save answer"
              header={<>
                <Chip tone="primary" className="px-3.5 py-2 capitalize">{q.category}</Chip>
                <h1 className="mt-4.5 mb-4.5 font-serif text-title">{q.text}</h1>
              </>}
              onSubmit={async (d) => {
                const now = Date.now()
                await put('answer', { id: crypto.randomUUID(), friendId: f.id, questionId: q.id, ...d, recordedAt: now, lastConfirmedAt: now })
                await record(f.id, q.id, 'answered')
              }}
              extra={<>
                <Button variant="ghost" onClick={() => record(f.id, q.id, 'skipped')}>Skip</Button>
                <Button variant="ghost" onClick={() => record(f.id, q.id, "dont_know")}>I don't know</Button>
              </>}
            />
          </div>
        </>
      ) : log ? (
        <>
          <div className="mt-16 flex flex-col items-center text-center">
            <IconBadge round><Sparkle size={36} /></IconBadge>
            <h1 className="mt-6 font-serif text-title">{planned.length ? "That's all for today" : 'Nothing to ask right now'}</h1>
            <p className="mt-2 text-ink-muted">
              {planned.length ? 'Nice work. Come back tomorrow for more.' : 'You’ve covered what there is to ask for now.'}
            </p>
          </div>
          <BottomActions>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="ghost" onClick={plan}>Give me more</Button>
              <Button onClick={close}>Done</Button>
            </div>
          </BottomActions>
        </>
      ) : null}
    </Screen>
  )
}
