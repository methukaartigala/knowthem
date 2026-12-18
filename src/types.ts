// Decrypted record shapes (CLAUDE.md §5). These only ever exist in memory on the device.

export type RecordType = 'friend' | 'memory' | 'answer' | 'settings' | 'dailyLog' | 'quiz' | 'comparison'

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

/**
 * A quiz I sent to a friend (Phase 2). Lives in my encrypted vault, which is the only place the quiz key is kept.
 * `id` is the Firestore quiz id (random, plaintext on the server).
 */
export interface Quiz {
  id: string
  friendId: string
  questionIds: string[]
  /** 256-bit quiz key, base64url. It only ever travels in the share link's #fragment. */
  key: string
  createdAt: number
  expiresAt: number
  /** I closed it myself. Expiry is separate (expiresAt). */
  closed: boolean
  /** Response ids already turned into answers, so a response is imported once. */
  importedResponseIds: string[]
  /** Set once I have looked for answers after it was closed or expired, so it need not be checked again. */
  checkedAfterEnd?: boolean
}

export type Outcome = 'right' | 'partly' | 'wrong'

/** My earlier answer or guess set against what the friend said in a quiz. */
export interface Comparison {
  id: string
  friendId: string
  questionId: string
  quizId: string
  /** The answer record created from the friend's quiz response. */
  quizAnswerId: string
  /** Snapshot of my answer at import time (it may change later). */
  myValue: string
  mySource: AnswerSource
  myConfidence: Answer['confidence']
  theirValue: string
  /** null = waiting for me to mark it (free text). */
  outcome: Outcome | null
  /** true when the app decided it (choice, yes/no, scale); false when I marked it. */
  auto: boolean
  createdAt: number
}
