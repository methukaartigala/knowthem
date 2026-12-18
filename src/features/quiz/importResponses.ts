// Turns friends' quiz responses into answers I can trust (source "quiz", confidence 5) and sets them against what I
// had said before. Idempotent: a response is imported once, and re-running after a crash changes nothing.
import { DecryptError, decryptQuizResponse, importQuizKey } from '../../crypto'
import { getDb } from '../../firebase/app'
import * as quizRepo from '../../firebase/quizRepo'
import { compareAnswers } from '../../lib/compare'
import { questionById } from '../../lib/questions'
import { useData } from '../../store/data'
import type { Answer, Comparison, Quiz } from '../../types'
import { quizStatus } from './service'

export interface ImportResult {
  /** Friend responses read for the first time. */
  responses: number
  /** Answers saved from them. */
  answers: number
  /** Comparisons that need me to mark them (free text). */
  toMark: number
  /** Responses that couldn't be read (damaged, or not made with this quiz's key) and were ignored. */
  skipped: number
}

let running: Promise<ImportResult> | null = null

/** Safe to call from several places at once: callers share one run. */
export function importQuizResponses(): Promise<ImportResult> {
  return (running ??= run().finally(() => { running = null }))
}

async function run(): Promise<ImportResult> {
  const result: ImportResult = { responses: 0, answers: 0, toMark: 0, skipped: 0 }
  const db = getDb()
  for (const quiz of useData.getState().quizzes) {
    // A closed or expired quiz gets one last look (an answer may have arrived just before), then it is left alone.
    if (quizStatus(quiz) !== 'open' && quiz.checkedAfterEnd) continue
    const ended = quizStatus(quiz) !== 'open'
    const fresh = (await quizRepo.listResponses(db, quiz.id)).filter((r) => !quiz.importedResponseIds.includes(r.id))
    const key = fresh.length ? await importQuizKey(quiz.key) : null
    const imported = [...quiz.importedResponseIds]
    for (const r of fresh) {
      try {
        const payload = await decryptQuizResponse(key!, quiz.id, r.id, r)
        const made = await saveAnswers(quiz, payload.answers)
        result.answers += made.answers
        result.toMark += made.toMark
        result.responses++
      } catch (e) {
        if (!(e instanceof DecryptError)) throw e
        result.skipped++ // someone with the link but not the key can only write noise; ignore it for good
      }
      imported.push(r.id)
    }
    if (fresh.length || (ended && !quiz.checkedAfterEnd)) {
      const latest = useData.getState().quizzes.find((q) => q.id === quiz.id) ?? quiz
      await useData.getState().put('quiz', { ...latest, importedResponseIds: imported, ...(ended ? { checkedAfterEnd: true } : {}) })
    }
  }
  return result
}

async function saveAnswers(quiz: Quiz, given: { questionId: string; value: string }[]) {
  const { put } = useData.getState()
  let answers = 0, toMark = 0
  for (const g of given) {
    const q = questionById.get(g.questionId)
    const value = String(g.value ?? '').trim().slice(0, 2000)
    if (!q || !quiz.questionIds.includes(q.id) || !value) continue // only what this quiz asked

    const mine = useData.getState().answers.filter((a) => a.friendId === quiz.friendId && a.questionId === q.id)
    const before = mine.filter((a) => a.source !== 'quiz').sort((a, b) => b.lastConfirmedAt - a.lastConfirmedAt)[0]
    const existing = mine.find((a) => a.source === 'quiz')
    const now = Date.now()
    const theirs: Answer = {
      id: existing?.id ?? crypto.randomUUID(), friendId: quiz.friendId, questionId: q.id, value,
      source: 'quiz', confidence: 5, recordedAt: now, lastConfirmedAt: now,
    }
    await put('answer', theirs)
    answers++

    if (!before) continue // nothing of mine to check
    const prior = useData.getState().comparisons.find((c) => c.friendId === quiz.friendId && c.questionId === q.id && c.quizId === quiz.id)
    const auto = compareAnswers(q.answerType, before.value, value)
    const cmp: Comparison = prior
      ? { ...prior, theirValue: value, quizAnswerId: theirs.id, ...(prior.theirValue !== value ? { outcome: auto, auto: auto !== null } : {}) }
      : {
          id: crypto.randomUUID(), friendId: quiz.friendId, questionId: q.id, quizId: quiz.id, quizAnswerId: theirs.id,
          myValue: before.value, mySource: before.source, myConfidence: before.confidence, theirValue: value,
          outcome: auto, auto: auto !== null, createdAt: now,
        }
    await put('comparison', cmp)
    if (cmp.outcome === null) toMark++
  }
  return { answers, toMark }
}
