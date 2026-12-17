import type { Answer } from '../types'
import { categories, questionById } from './questions'

/** Phase 1: coverage only — how many question categories have at least one answer. (Accuracy arrives with quizzes in Phase 2.) */
export function coverage(friendId: string, answers: Answer[]) {
  const mine = answers.filter((a) => a.friendId === friendId)
  const covered = new Set(mine.map((a) => questionById.get(a.questionId)?.category).filter(Boolean))
  return { answered: mine.length, categoriesCovered: covered.size, categoriesTotal: categories.length, ratio: covered.size / categories.length }
}
