import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { BottomActions, Button, ChoiceChip, Chip, ErrorText, Notice, Page, Screen, TopBar, cx } from '../../components/ui'
import { categories, questions } from '../../lib/questions'
import { useData } from '../../store/data'
import { useSession } from '../../store/session'
import { DEFAULT_QUIZ_DAYS, QUIZ_MAX, QUIZ_MIN, createQuizForFriend, firstName } from './service'

const durations = [{ days: 7, label: '7 days' }, { days: 14, label: '14 days' }, { days: 30, label: '30 days' }]

export function QuizBuilder() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const friend = useData((s) => s.friends.find((f) => f.id === id))
  const answers = useData((s) => s.answers)
  const userName = useSession((s) => s.user?.displayName)
  const [picked, setPicked] = useState<string[]>([])
  const [category, setCategory] = useState<string>('all')
  const [sensitive, setSensitive] = useState(false)
  const [days, setDays] = useState(DEFAULT_QUIZ_DAYS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Questions I've already answered about this friend come first: those are the ones I can be marked on.
  const mine = useMemo(() => new Set(answers.filter((a) => a.friendId === id && a.source !== 'quiz').map((a) => a.questionId)), [answers, id])
  const list = useMemo(
    () => questions
      .filter((q) => (sensitive || !q.sensitive) && (category === 'all' || q.category === category))
      .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id))),
    [sensitive, category, mine],
  )

  if (!friend) return <Page title="Not found"><p className="text-ink-muted">That friend doesn't exist.</p></Page>
  const first = firstName(friend.name)
  const count = picked.length
  const ok = count >= QUIZ_MIN && count <= QUIZ_MAX

  const toggle = (qid: string) => {
    setError('')
    setPicked((p) => (p.includes(qid) ? p.filter((x) => x !== qid) : p.length >= QUIZ_MAX ? p : [...p, qid]))
  }
  const suggest = () => setPicked(questions.filter((q) => !q.sensitive && mine.has(q.id)).slice(0, 10).map((q) => q.id))

  async function create() {
    setBusy(true)
    setError('')
    try {
      const quiz = await createQuizForFriend({ friend: friend!, questionIds: picked, days, askerName: firstName(userName) })
      nav(`/quizzes/${quiz.id}`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the quiz. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <Screen>
      <TopBar onBack={() => nav(-1)} back="close" backLabel="Cancel" right={<span className="w-6" />}>
        <h1 className="text-center text-heading">Quiz for {first}</h1>
      </TopBar>
      <p className="mt-5 text-ink-muted">
        Pick {QUIZ_MIN}–{QUIZ_MAX} questions. {first} answers them on their phone, no account needed, and their answers become the truth.
      </p>

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className={cx('text-label', ok ? 'text-sage' : 'text-ink-muted')} aria-live="polite">{count} of {QUIZ_MAX} selected{count < QUIZ_MIN && ` · at least ${QUIZ_MIN}`}</p>
        {mine.size > 0 && <Button variant="link" onClick={suggest}>Pick ones I've answered</Button>}
      </div>

      <div role="radiogroup" aria-label="Category" className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6 pb-1">
        {['all', ...categories].map((c) => (
          <ChoiceChip key={c} selected={category === c} onClick={() => setCategory(c)} className="shrink-0 capitalize">{c}</ChoiceChip>
        ))}
      </div>

      <label className="mt-3 flex items-center gap-2 text-caption text-ink-muted">
        <input type="checkbox" className="size-4 accent-primary" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} />
        Include sensitive questions (health, religion, politics…)
      </label>
      {sensitive && (
        <Notice tone="honey" className="mt-2">
          Sensitive answers are only ever stored when {first} gives them here, through the quiz. {first} can skip any question.
        </Notice>
      )}

      <ul className="mt-4 space-y-2">
        {list.map((q) => {
          const on = picked.includes(q.id)
          const full = !on && count >= QUIZ_MAX
          return (
            <li key={q.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={full}
                onClick={() => toggle(q.id)}
                className={cx(
                  'press flex w-full items-start gap-3 rounded-sm border-[1.5px] bg-surface p-3.5 text-left disabled:opacity-45',
                  on ? 'border-primary' : 'border-transparent shadow-card',
                )}
              >
                <span aria-hidden className={cx('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-[7px] border-[1.5px]', on ? 'border-primary bg-primary text-on-primary' : 'border-border')}>
                  {on && <Check size={16} strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{q.text}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="text-caption text-ink-faint capitalize">{q.category}</span>
                    {mine.has(q.id) && <Chip tone="sage" className="px-2 py-0.5 text-caption">You answered</Chip>}
                    {q.sensitive && <Chip tone="honey" className="px-2 py-0.5 text-caption">Sensitive</Chip>}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <BottomActions>
        <div role="radiogroup" aria-label="Link stays open for" className="mb-3 flex items-center gap-2">
          <span className="text-caption text-ink-muted">Open for</span>
          {durations.map((d) => <ChoiceChip key={d.days} selected={days === d.days} onClick={() => setDays(d.days)}>{d.label}</ChoiceChip>)}
        </div>
        <ErrorText>{error}</ErrorText>
        <Button disabled={!ok || busy} onClick={create}>{busy ? 'Creating…' : 'Create quiz link'}</Button>
      </BottomActions>
    </Screen>
  )
}
