// Decrypted record shapes (CLAUDE.md §5). These only ever exist in memory on the device.

export type RecordType = 'friend' | 'memory' | 'answer' | 'settings' | 'dailyLog'

export interface Friend {
  id: string
  name: string
  /** base64 data URL, JPEG, max 512px, < 150 KB */
  photo?: string
  /** YYYY-MM-DD, or --MM-DD when the year is unknown */
  birthday?: string
  nickname?: string
  howWeMet?: string
  customFields: { label: string; value: string }[]
  createdAt: number
}

export interface Memory {
  id: string
  friendId: string
  date: string // YYYY-MM-DD
  title: string
  note: string
  tags: string[]
}

export type AnswerSource = 'they_told_me' | 'i_observed' | 'my_guess' | 'quiz'

export interface Answer {
  id: string
  friendId: string
  questionId: string
  value: string
  source: AnswerSource
  confidence: 1 | 2 | 3 | 4 | 5
  recordedAt: number
  lastConfirmedAt: number
}

export interface Settings {
  id: 'settings'
  aiProvider: 'off' | 'gemini_free' | 'gemini_paid' | 'on_device'
  dailyQuestionCount: number
  autoLockMinutes: number
  theme: 'system' | 'light' | 'dark'
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  aiProvider: 'off',
  dailyQuestionCount: 5,
  autoLockMinutes: 10,
  theme: 'system',
}

/** What I did with each daily question on a given day (so skips and "don't know" are remembered). */
export interface DailyLog {
  id: string // random UUID — record ids are plaintext on the server, so they must not contain the date
  date: string // YYYY-MM-DD
  /** The questions picked for this day, kept so the list stays stable when the app is reopened. */
  planned: { friendId: string; questionId: string }[]
  entries: { friendId: string; questionId: string; result: 'answered' | 'skipped' | 'dont_know' }[]
}

export type QuestionCategory =
  | 'favourites' | 'food' | 'habits' | 'history' | 'family' | 'opinions'
  | 'values' | 'hypotheticals' | 'what would they do' | 'pet peeves' | 'dreams/goals'

export interface Question {
  id: string
  text: string
  category: QuestionCategory
  answerType: 'short_text' | 'choice' | 'scale' | 'yes_no'
  options?: string[]
  sensitive: boolean
}
