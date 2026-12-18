// The page a friend opens from a quiz link (/q/{id}#{key}). No Google account, no vault: the friend is signed in
// silently as an anonymous user on a separate Firebase app. The key comes from the URL fragment, which browsers never
// send to a server, and answers are encrypted with it on this device before they are written (once).
import { useEffect, useState } from 'react'
import { Heart, ShieldCheck } from 'lucide-react'
import {
  DecryptError, InvalidQuizKeyError, type QuizContent, decryptQuiz, encryptQuizResponse, importQuizKey,
} from '../../crypto'
import { getQuizDb } from '../../firebase/app'
import { signInQuizTaker } from '../../firebase/auth'
import * as quizRepo from '../../firebase/quizRepo'
import { BottomActions, Button, ChoiceChip, Chip, ErrorText, IconBadge, Notice, Screen, TopBar, cx } from '../../components/ui'

type Phase =
  | { name: 'loading' }
  | { name: 'invalid' }
  | { name: 'unavailable' }
  | { name: 'error'; message: string }
  | { name: 'intro'; quiz: QuizContent }
  | { name: 'asking'; quiz: QuizContent }
  | { name: 'done'; asker: string }

const doneKey = (id: string) => `knowthem:quiz-sent:${id}` // only a marker that I answered; no answers, no key

export function quizIdFromPath(path: string) {
  return /^\/q\/([^/?#]+)/.exec(path)?.[1] ?? ''
}

export function QuizPage() {
  const quizId = quizIdFromPath(location.pathname)
  const [phase, setPhase] = useState<Phase>({ name: 'loading' })
  const [key, setKey] = useState<CryptoKey | null>(null)
  const [uid, setUid] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (!quizId) return setPhase({ name: 'invalid' })
        const k = await importQuizKey(location.hash.slice(1))
        const me = await signInQuizTaker()
        const sealed = await quizRepo.getQuiz(getQuizDb(), quizId)
        if (cancelled) return
        if (!sealed) return setPhase({ name: 'unavailable' })
        const quiz = await decryptQuiz(k, quizId, sealed)
        if (cancelled) return
        setKey(k)
        setUid(me)
        setPhase(localStorage.getItem(doneKey(quizId)) ? { name: 'done', asker: quiz.askerName } : { name: 'intro', quiz })
      } catch (e) {
        if (cancelled) return
        if (e instanceof InvalidQuizKeyError || e instanceof DecryptError) return setPhase({ name: 'invalid' })
        setPhase({ name: 'error', message: "We couldn't reach the server. Check your connection and try again." })
      }
    })()
    return () => { cancelled = true }
  }, [quizId])

  switch (phase.name) {
    case 'loading':
      return <Screen><p className="mt-24 text-center text-ink-muted" role="status">Opening your quiz…</p></Screen>
    case 'invalid':
      return <Message title="This link doesn't work" body="It looks incomplete or damaged. Ask your friend to send the whole link again." />
    case 'unavailable':
      return <Message title="This quiz is no longer open" body="It may have been closed, have expired, or the link may be wrong. Ask your friend for a new one." />
    case 'error':
      return <Message title="Something went wrong" body={phase.message} action={<Button onClick={() => location.reload()}>Try again</Button>} />
    case 'done':
      return <Thanks asker={phase.asker} />
    case 'intro':
      return <Intro quiz={phase.quiz} onStart={() => setPhase({ name: 'asking', quiz: phase.quiz })} />
    case 'asking':
      return (
        <Asking
          quiz={phase.quiz}
          onSend={async (answers) => {
            const sealed = await encryptQuizResponse(key!, quizId, uid, { v: 1, answers })
            try {
              await quizRepo.submitResponse(getQuizDb(), quizId, uid, sealed)
            } catch (e) {
              // Write-once: a second send (or a quiz closed meanwhile) is refused by the server.
              if ((e as { code?: string }).code !== 'permission-denied') throw e
              throw new Error("We couldn't send your answers. You may have already sent them, or the quiz was closed.", { cause: e })
            }
            localStorage.setItem(doneKey(quizId), '1')
            setPhase({ name: 'done', asker: phase.quiz.askerName })
          }}
        />
      )
  }
}

export function Message({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <Screen>
      <div className="mt-24 flex flex-col items-center text-center">
        <IconBadge round><Heart size={36} /></IconBadge>
        <h1 className="mt-6 font-serif text-title">{title}</h1>
        <p className="mt-2 text-ink-muted">{body}</p>
      </div>
      {action && <BottomActions>{action}</BottomActions>}
    </Screen>
  )
}

export function Thanks({ asker }: { asker: string }) {
  return (
    <Screen>
      <div className="mt-24 flex flex-col items-center text-center">
        <IconBadge round><Heart size={36} /></IconBadge>
        <h1 className="mt-6 font-serif text-title">Thank you!</h1>
        <p className="mt-2 text-ink-muted">Your answers are on their way to {asker}, scrambled so only they can read them. You can close this page.</p>
      </div>
    </Screen>
  )
}

export function Intro({ quiz, onStart }: { quiz: QuizContent; onStart: () => void }) {
  const n = quiz.questions.length
  return (
    <Screen>
      <p className="mt-6 text-label text-primary-dark">KnowThem</p>
      <h1 className="mt-1 font-serif text-display">{quiz.askerName} would like to know you better</h1>
      <p className="mt-3 text-ink-muted">
        {quiz.askerName} picked {n} question{n === 1 ? '' : 's'} for you. It takes a couple of minutes and you don't need an account.
        Only answer if you know {quiz.askerName}.
      </p>
      <ul className="mt-5 space-y-3 text-body">
        <li className="flex gap-3"><span aria-hidden className="mt-2 size-2 shrink-0 rounded-pill bg-primary" />Your answers count as what you really said, so {quiz.askerName} can see how well they know you.</li>
        <li className="flex gap-3"><span aria-hidden className="mt-2 size-2 shrink-0 rounded-pill bg-primary" />You can skip any question you'd rather not answer.</li>
        <li className="flex gap-3"><span aria-hidden className="mt-2 size-2 shrink-0 rounded-pill bg-primary" />You can send your answers once, and can't change them after.</li>
      </ul>
      <Notice tone="sage" icon={<ShieldCheck size={20} />} className="mt-6">
        Your answers are scrambled on your phone with a key that only {quiz.askerName} has. We can't read them, and neither can anyone else.
      </Notice>
      <BottomActions><Button onClick={onStart}>Start</Button></BottomActions>
    </Screen>
  )
}

export function Asking({ quiz, onSend }: { quiz: QuizContent; onSend: (a: { questionId: string; value: string }[]) => Promise<void> }) {
  const [i, setI] = useState(0)
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const q = quiz.questions[i]!
  const last = i === quiz.questions.length - 1
  const value = values[q.id] ?? ''
  const given = Object.entries(values).filter(([, v]) => v.trim()).map(([questionId, v]) => ({ questionId, value: v.trim() }))
  const set = (v: string) => setValues((s) => ({ ...s, [q.id]: v }))
  const options = q.answerType === 'yes_no' ? ['Yes', 'No'] : q.answerType === 'scale' ? ['1', '2', '3', '4', '5'] : q.answerType === 'choice' ? q.options ?? [] : null

  async function next(skip: boolean) {
    if (skip) set('')
    if (!last) { setI(i + 1); return }
    const final = skip ? given.filter((a) => a.questionId !== q.id) : given
    if (!final.length) return setError('Answer at least one question to send.')
    setBusy(true)
    setError('')
    try { await onSend(final) } catch (e) { setError(e instanceof Error ? e.message : 'Could not send. Check your connection and try again.'); setBusy(false) }
  }

  return (
    <Screen>
      <TopBar right={<span className="text-label text-ink-muted" aria-hidden>{i + 1}/{quiz.questions.length}</span>} onBack={i > 0 ? () => setI(i - 1) : undefined} backLabel="Previous question">
        <div className={cx('flex gap-1.5', i > 0 && 'ml-2.5')} aria-hidden>
          {quiz.questions.map((_, n) => <span key={n} className={cx('h-1.5 flex-1 rounded-pill', n < i ? 'bg-primary' : n === i ? 'bg-primary-soft' : 'bg-surface-warm')} />)}
        </div>
      </TopBar>
      <p className="mt-7 text-label text-ink-muted">A question from {quiz.askerName}</p>
      <div key={q.id} className="mt-3 animate-slide-in rounded-lg bg-surface px-5 py-5.5 shadow-card">
        <Chip tone="primary" className="px-3.5 py-2">Question {i + 1}</Chip>
        <h1 className="mt-4.5 mb-4.5 font-serif text-title">{q.text}</h1>
        {options ? (
          <>
            {q.answerType === 'scale' && <p className="mb-2 text-caption text-ink-muted">1 = not at all, 5 = very much</p>}
            <div role="radiogroup" aria-label="Your answer" className="flex flex-wrap gap-2">
              {options.map((o) => <ChoiceChip key={o} selected={value === o} onClick={() => set(o)}>{o}</ChoiceChip>)}
            </div>
          </>
        ) : (
          <input
            aria-label="Your answer"
            placeholder="Type your answer"
            value={value}
            onChange={(e) => set(e.target.value)}
            className="h-14 w-full rounded-md border-[1.5px] border-border bg-bg px-4 text-body text-ink outline-none transition-colors focus:border-primary"
          />
        )}
      </div>
      <BottomActions>
        <ErrorText>{error}</ErrorText>
        <div className="mb-3"><Button variant="ghost" disabled={busy} onClick={() => next(true)}>Prefer not to say</Button></div>
        <Button disabled={busy || !value.trim()} onClick={() => next(false)}>{last ? (busy ? 'Sending…' : 'Send my answers') : 'Next'}</Button>
      </BottomActions>
    </Screen>
  )
}
