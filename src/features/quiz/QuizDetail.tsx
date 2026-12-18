import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, Copy, Share2, ShieldCheck } from 'lucide-react'
import { Button, Card, Chip, ErrorText, Notice, Page, Screen, TopBar, type Tone } from '../../components/ui'
import { questionById } from '../../lib/questions'
import { importQuizResponses } from './importResponses'
import { useData } from '../../store/data'
import { closeQuizNow, daysLeft, deleteQuizEverywhere, firstName, quizLink, quizStatus } from './service'

const statusTone: Record<ReturnType<typeof quizStatus>, Tone> = { open: 'sage', closed: 'neutral', expired: 'honey' }

export function QuizDetail() {
  const { quizId = '' } = useParams()
  const nav = useNavigate()
  const quiz = useData((s) => s.quizzes.find((q) => q.id === quizId))
  const friend = useData((s) => s.friends.find((f) => f.id === quiz?.friendId))
  const answers = useData((s) => s.answers)
  const [checkMsg, setCheckMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!quiz) return <Page title="Not found"><Link to="/" className="text-label text-primary-dark">Back to friends</Link></Page>
  const first = firstName(friend?.name) || 'your friend'
  const status = quizStatus(quiz)
  const link = quizLink(quiz)
  const back = friend ? `/friends/${friend.id}` : '/'
  const canShare = typeof navigator.share === 'function'
  const label = status === 'open' ? `Open · ${daysLeft(quiz)} day${daysLeft(quiz) === 1 ? '' : 's'} left` : status === 'closed' ? 'Closed' : 'Expired'

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy. Press and hold the link to copy it.')
    }
  }

  const asked = quiz.questionIds.filter((id) => questionById.has(id))
  const got = answers.filter((a) => a.friendId === quiz.friendId && a.source === 'quiz' && asked.includes(a.questionId)).length

  async function check() {
    setCheckMsg('')
    await run(async () => {
      const r = await importQuizResponses()
      setCheckMsg(r.answers ? `Got ${r.answers} new answer${r.answers === 1 ? '' : 's'} from ${first}.` : 'No new answers yet.')
    }, "Couldn't check. Are you online?")
  }

  async function run(fn: () => Promise<void>, failMsg: string) {
    setBusy(true)
    setError('')
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : failMsg) } finally { setBusy(false) }
  }

  return (
    <Screen>
      <TopBar onBack={() => nav(back)} backLabel={`Back to ${first}`} />
      <h1 className="mt-5 font-serif text-title">Quiz for {first}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Chip tone={statusTone[status]}>{label}</Chip>
        <span className="text-label text-ink-muted">{quiz.questionIds.filter((id) => questionById.has(id)).length} questions</span>
      </div>

      {status === 'open' ? (
        <Card className="mt-5">
          <h2 className="text-heading">Send this link to {first}</h2>
          <p className="mt-1 text-label font-normal text-ink-muted">
            They open it on their phone, no account needed. Anyone with the whole link can answer, so only send it to {first}.
          </p>
          <p data-testid="quiz-link" className="mt-3 rounded-sm bg-bg p-3 font-mono text-caption break-all select-all">{link}</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="sm" onClick={copy}>{copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy link'}</Button>
            {canShare && (
              <Button variant="secondary" size="sm" onClick={() => navigator.share({ title: 'A quiz for you', text: `Would you answer a few questions about yourself?`, url: link }).catch(() => {})}>
                <Share2 size={18} /> Share…
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <Notice tone="neutral" className="mt-5">
          {status === 'closed' ? `You closed this quiz, so ${first} can't answer any more.` : `This quiz has expired, so ${first} can't answer any more.`}
          {' '}Answers already sent are still yours.
        </Notice>
      )}

      <Card className="mt-4">
        <h2 className="text-heading">Answers</h2>
        <p className="mt-1 text-body">
          {quiz.importedResponseIds.length === 0 ? `${first} hasn't answered yet.` : `${first} answered ${got} of ${asked.length} questions.`}
        </p>
        <div className="mt-3 space-y-2.5">
          {quiz.importedResponseIds.length > 0 && (
            <Link to={`/quizzes/${quiz.id}/results`} className="press inline-flex h-9.5 w-full items-center justify-center rounded-sm bg-primary px-3.5 text-label font-semibold text-on-primary">See results</Link>
          )}
          <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={check}>Check for answers</Button>
        </div>
        {checkMsg && <p role="status" className="mt-2 text-label text-sage">{checkMsg}</p>}
      </Card>

      <Notice tone="sage" icon={<ShieldCheck size={20} />} className="mt-4">
        The part of the link after the # is the key to the quiz. It never reaches our server, and the server only stores scrambled data.
      </Notice>

      <ErrorText>{error}</ErrorText>

      <div className="mt-auto space-y-3 pt-8">
        {status === 'open' && (
          <Button variant="ghost" disabled={busy} onClick={() => { if (confirm(`Close this quiz? ${first} won't be able to answer any more.`)) void run(() => closeQuizNow(quiz), 'Could not close the quiz.') }}>
            Close quiz
          </Button>
        )}
        <Button variant="ghost" className="text-primary-dark!" disabled={busy} onClick={() => {
          if (confirm(`Delete this quiz and any answers ${first} sent? This can't be undone.`)) void run(async () => { await deleteQuizEverywhere(quiz); nav(back, { replace: true }) }, 'Could not delete the quiz.')
        }}>
          Delete quiz
        </Button>
      </div>
    </Screen>
  )
}
