import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Chip, Page, Screen, TopBar, type Tone, cx } from '../../components/ui'
import { questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { Comparison, Outcome } from '../../types'
import { sourceLabels, sourceTones } from '../questions/AnswerForm'
import { firstName } from './service'

const outcomes: { value: Outcome; label: string; tone: Tone; on: string }[] = [
  { value: 'right', label: 'Right', tone: 'sage', on: 'bg-sage text-white border-sage' },
  { value: 'partly', label: 'Partly', tone: 'honey', on: 'bg-honey text-white border-honey' },
  { value: 'wrong', label: 'Wrong', tone: 'primary', on: 'bg-primary text-white border-primary' },
]

export function QuizResults() {
  const { quizId = '' } = useParams()
  const nav = useNavigate()
  const quiz = useData((s) => s.quizzes.find((q) => q.id === quizId))
  const friend = useData((s) => s.friends.find((f) => f.id === quiz?.friendId))
  const comparisons = useData((s) => s.comparisons)
  const answers = useData((s) => s.answers)
  const put = useData((s) => s.put)

  if (!quiz) return <Page title="Not found"><Link to="/" className="text-label text-primary-dark">Back to friends</Link></Page>
  const first = firstName(friend?.name) || 'They'
  const order = (id: string) => quiz.questionIds.indexOf(id)
  const mine = comparisons.filter((c) => c.quizId === quiz.id && questionById.has(c.questionId)).sort((a, b) => order(a.questionId) - order(b.questionId))
  const pending = mine.filter((c) => c.outcome === null)
  const checked = mine.filter((c) => c.outcome !== null)
  const compared = new Set(mine.map((c) => c.questionId))
  const learned = answers
    .filter((a) => a.friendId === quiz.friendId && a.source === 'quiz' && quiz.questionIds.includes(a.questionId) && !compared.has(a.questionId) && questionById.has(a.questionId))
    .sort((a, b) => order(a.questionId) - order(b.questionId))
  const count = (o: Outcome) => checked.filter((c) => c.outcome === o).length
  const mark = (c: Comparison, outcome: Outcome) => put('comparison', { ...c, outcome, auto: false })

  return (
    <Screen>
      <TopBar onBack={() => nav(`/quizzes/${quiz.id}`)} backLabel="Back to quiz" />
      <h1 className="mt-5 font-serif text-title">How well you knew {first}</h1>

      {quiz.importedResponseIds.length === 0 ? (
        <Card className="mt-5"><p className="text-ink-muted">{first} hasn't answered yet. When they do, you'll see their answers next to yours here.</p></Card>
      ) : (
        <>
          <Card className="mt-5">
            <div className="grid grid-cols-3 text-center">
              {outcomes.map((o) => (
                <div key={o.value}>
                  <p className="font-serif text-title">{count(o.value)}</p>
                  <p className="text-caption text-ink-muted">{o.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-caption text-ink-muted">
              {mine.length === 0 ? `You hadn't answered any of these about ${first} before, so there's nothing to check yet.` : pending.length ? `${pending.length} waiting for you to mark.` : 'Everything is checked.'}
            </p>
          </Card>

          {pending.length > 0 && (
            <section className="mt-5" aria-label="Needs your call">
              <h2 className="mb-2 text-heading">Your call</h2>
              <p className="mb-3 text-label font-normal text-ink-muted">Their answer is in their own words. Was yours right?</p>
              <div className="space-y-2.5">{pending.map((c) => <Row key={c.id} c={c} first={first} onMark={mark} />)}</div>
            </section>
          )}

          {checked.length > 0 && (
            <section className="mt-5" aria-label="Checked">
              <h2 className="mb-2 text-heading">Checked</h2>
              <div className="space-y-2.5">{checked.map((c) => <Row key={c.id} c={c} first={first} onMark={mark} />)}</div>
            </section>
          )}

          {learned.length > 0 && (
            <section className="mt-5" aria-label="New to you">
              <h2 className="mb-2 text-heading">New to you</h2>
              <p className="mb-3 text-label font-normal text-ink-muted">You hadn't answered these, so there's nothing to score. They're saved on {first}'s profile.</p>
              <div className="space-y-2.5">
                {learned.map((a) => (
                  <div key={a.id} className="rounded-sm bg-surface p-3.5 shadow-card">
                    <p className="text-caption text-ink-muted">{questionById.get(a.questionId)!.text}</p>
                    <p className="mt-1.5 text-body font-semibold">{a.value}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <div className="mt-8"><Button variant="ghost" onClick={() => nav(friend ? `/friends/${friend.id}` : '/')}>Back to {first === 'They' ? 'friends' : first}</Button></div>
    </Screen>
  )
}

function Row({ c, first, onMark }: { c: Comparison; first: string; onMark: (c: Comparison, o: Outcome) => void }) {
  const q = questionById.get(c.questionId)!
  return (
    <div className="rounded-sm bg-surface p-3.5 shadow-card">
      <p className="text-caption text-ink-muted">{q.text}</p>
      <div className="mt-2.5 grid grid-cols-2 gap-3">
        <div>
          <p className="text-caption text-ink-faint">You said</p>
          <p className="mt-0.5 text-body font-semibold break-words">{c.myValue}</p>
          <Chip tone={sourceTones[c.mySource]} className="mt-1.5 px-2.5 py-0.5 text-caption">{sourceLabels[c.mySource]}</Chip>
          <p className="mt-1 text-caption text-ink-faint">Sure {c.myConfidence}/5</p>
        </div>
        <div>
          <p className="text-caption text-ink-faint">{first} said</p>
          <p className="mt-0.5 text-body font-semibold break-words">{c.theirValue}</p>
        </div>
      </div>
      <div role="radiogroup" aria-label={`Was your answer to "${q.text}" right?`} className="mt-3 flex gap-2">
        {outcomes.map((o) => {
          const on = c.outcome === o.value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onMark(c, o.value)}
              className={cx('press h-9 flex-1 rounded-pill border-[1.5px] text-label', on ? o.on : 'border-border bg-surface text-ink-muted')}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {c.outcome !== null && <p className="mt-1.5 text-caption text-ink-faint">{c.auto ? 'Decided automatically. Tap to change.' : 'Marked by you.'}</p>}
    </div>
  )
}
