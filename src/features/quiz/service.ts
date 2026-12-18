// Owner-side quiz operations: create, close, delete. Plain functions so screens and tests share one path.
import { encryptQuiz, generateQuizKey } from '../../crypto'
import { getDb } from '../../firebase/app'
import * as quizRepo from '../../firebase/quizRepo'
import { questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import { useSession } from '../../store/session'
import type { Friend, Quiz } from '../../types'

export const QUIZ_MIN = 5
export const QUIZ_MAX = 20
export const DEFAULT_QUIZ_DAYS = 14
const DAY = 86_400_000

export type QuizStatus = 'open' | 'closed' | 'expired'

export const quizStatus = (q: Pick<Quiz, 'closed' | 'expiresAt'>, now = Date.now()): QuizStatus =>
  q.closed ? 'closed' : q.expiresAt <= now ? 'expired' : 'open'

export const daysLeft = (q: Pick<Quiz, 'expiresAt'>, now = Date.now()) => Math.max(0, Math.ceil((q.expiresAt - now) / DAY))

/** The key is in the #fragment, which browsers never send to the server. */
export const quizLink = (q: Pick<Quiz, 'id' | 'key'>, origin = location.origin) => `${origin}/q/${q.id}#${q.key}`

export const firstName = (name?: string | null) => name?.trim().split(/\s+/)[0] || ''

export async function createQuizForFriend(opts: { friend: Friend; questionIds: string[]; days?: number; askerName: string }): Promise<Quiz> {
  const ids = [...new Set(opts.questionIds)].filter((id) => questionById.has(id))
  if (ids.length < QUIZ_MIN || ids.length > QUIZ_MAX) throw new Error(`Pick between ${QUIZ_MIN} and ${QUIZ_MAX} questions.`)
  const uid = useSession.getState().user?.uid
  if (!uid) throw new Error('You are signed out.')
  const days = Math.min(30, Math.max(1, Math.round(opts.days ?? DEFAULT_QUIZ_DAYS)))

  const id = crypto.randomUUID()
  const { key, encoded } = await generateQuizKey()
  const sealed = await encryptQuiz(key, id, {
    v: 1,
    askerName: opts.askerName || 'A friend',
    questions: ids.map((qid) => {
      const q = questionById.get(qid)!
      return { id: q.id, text: q.text, answerType: q.answerType, ...(q.options ? { options: q.options } : {}) }
    }),
  })
  const now = Date.now()
  const quiz: Quiz = { id, friendId: opts.friend.id, questionIds: ids, key: encoded, createdAt: now, expiresAt: now + days * DAY, closed: false, importedResponseIds: [] }
  // Server first: if that fails nothing is saved. The vault record (which holds the key) follows.
  await quizRepo.createQuiz(getDb(), id, { ...sealed, ownerUid: uid, createdAt: now, expiresAt: quiz.expiresAt, open: true })
  await useData.getState().put('quiz', quiz)
  return quiz
}

export async function closeQuizNow(quiz: Quiz) {
  await quizRepo.closeQuiz(getDb(), quiz.id)
  await useData.getState().put('quiz', { ...quiz, closed: true })
}

/** Removes the quiz and anything friends sent, from the server and from my vault. */
export async function deleteQuizEverywhere(quiz: Quiz) {
  await quizRepo.deleteQuiz(getDb(), quiz.id)
  await useData.getState().remove('quiz', quiz.id)
}
