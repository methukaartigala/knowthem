import type { Answer } from '../types'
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
