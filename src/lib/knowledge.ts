import type { Answer, Comparison, Friend, Outcome } from '../types'
import { categories, questionById, questions } from './questions'

/** Phase 1: coverage only — how many question categories have at least one answer. (Accuracy arrives with quizzes in Phase 2.) */
export function coverage(friendId: string, answers: Answer[]) {
  const mine = answers.filter((a) => a.friendId === friendId)
  const covered = new Set(mine.map((a) => questionById.get(a.questionId)?.category).filter(Boolean))
  return { answered: mine.length, categoriesCovered: covered.size, categoriesTotal: categories.length, ratio: covered.size / categories.length }
}

/** Per category: how many of its questions have an answer. Used for the bars on a friend's profile. */
export function categoryCoverage(friendId: string, answers: Answer[]) {
  const answered = new Set(answers.filter((a) => a.friendId === friendId).map((a) => a.questionId))
  return categories.map((category) => {
    const qs = questions.filter((q) => q.category === category)
    const count = qs.filter((q) => answered.has(q.id)).length
    return { category, answered: count, total: qs.length, ratio: qs.length ? count / qs.length : 0 }
  })
}

// ── Phase 2: knowledge score ────────────────────────────────────────────────────────────────────────────────────

/** Accuracy is only shown (and used for ranking) once this many of my guesses about a friend have been checked. */
export const MIN_CHECKED = 3

const POINTS: Record<Outcome, number> = { right: 1, partly: 0.5, wrong: 0 }

export interface Knowledge {
  /** Weighted accuracy of my checked guesses, 0..1. null until MIN_CHECKED guesses are checked. */
  accuracy: number | null
  checked: number
  right: number
  partly: number
  wrong: number
  /** Comparisons still waiting for me to mark them. */
  pending: number
  coverage: ReturnType<typeof coverage>
}

/**
 * How well I know a friend, as two separate numbers (CLAUDE.md §6):
 *  - accuracy: of my guesses that the friend has since answered themselves, how many were right.
 *    right = 1, partly = ½, wrong = 0, each weighted by how sure I said I was (1–5), so a confident miss costs more
 *    than an unsure one and a confident hit earns more.
 *  - coverage: how many question categories have at least one answer.
 */
export function knowledge(friendId: string, answers: Answer[], comparisons: Comparison[]): Knowledge {
  const mine = comparisons.filter((c) => c.friendId === friendId)
  const done = mine.filter((c): c is Comparison & { outcome: Outcome } => c.outcome !== null)
  const weight = done.reduce((s, c) => s + c.myConfidence, 0)
  const points = done.reduce((s, c) => s + c.myConfidence * POINTS[c.outcome], 0)
  const n = (o: Outcome) => done.filter((c) => c.outcome === o).length
  return {
    accuracy: done.length >= MIN_CHECKED && weight > 0 ? points / weight : null,
    checked: done.length,
    right: n('right'), partly: n('partly'), wrong: n('wrong'),
    pending: mine.length - done.length,
    coverage: coverage(friendId, answers),
  }
}

/** Friends with a score first (best accuracy, then coverage), then the rest by coverage. */
export function rankFriends(friends: Friend[], answers: Answer[], comparisons: Comparison[]) {
  const rows = friends.map((friend) => ({ friend, k: knowledge(friend.id, answers, comparisons) }))
  return rows.sort((a, b) => {
    const ra = a.k.accuracy !== null, rb = b.k.accuracy !== null
    if (ra !== rb) return ra ? -1 : 1
    if (ra && rb && a.k.accuracy !== b.k.accuracy) return b.k.accuracy! - a.k.accuracy!
    return b.k.coverage.ratio - a.k.coverage.ratio || b.k.coverage.answered - a.k.coverage.answered || a.friend.name.localeCompare(b.friend.name)
  })
}
