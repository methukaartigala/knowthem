import raw from '../data/questions.json'
import type { Question, QuestionCategory } from '../types'

export const questions = raw as Question[]
export const questionById = new Map(questions.map((q) => [q.id, q]))
export const categories = [...new Set(questions.map((q) => q.category))] as QuestionCategory[]
/** Sensitive questions are never asked by me — only through a quiz the friend answers themselves. */
export const askableQuestions = questions.filter((q) => !q.sensitive)
