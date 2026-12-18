import type { Answer, DailyLog, Friend } from '../types'
import { askableQuestions, questionById } from './questions'

const DONT_KNOW_COOLDOWN_DAYS = 30
const SKIP_COOLDOWN_DAYS = 7

/** Small deterministic PRNG so the same day gives the same picks. */
export function seeded(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000)

export interface PickInput {
  friends: Friend[]
  answers: Answer[]
  logs: DailyLog[]
  count: number
  date: string // YYYY-MM-DD
  alreadyPlanned?: { friendId: string; questionId: string }[]
}

/**
 * Pick friends/categories where I have the fewest answers. Skips questions already answered,
 * planned today, "don't know"-ed in the last 30 days, or skipped in the last 7. Never picks sensitive questions.
 */
export function pickDailyQuestions({ friends, answers, logs, count, date, alreadyPlanned = [] }: PickInput) {
  const rand = seeded(`${date}:${alreadyPlanned.length}`)
  const answered = new Set(answers.map((a) => `${a.friendId}|${a.questionId}`))
  const blocked = new Set(alreadyPlanned.map((p) => `${p.friendId}|${p.questionId}`))
  for (const log of logs)
    for (const e of log.entries) {
      const age = dayDiff(date, log.date)
      if ((e.result === 'dont_know' && age < DONT_KNOW_COOLDOWN_DAYS) || (e.result === 'skipped' && age < SKIP_COOLDOWN_DAYS))
        blocked.add(`${e.friendId}|${e.questionId}`)
    }

  const perCat = new Map<string, number>()
  const perFriend = new Map<string, number>()
  for (const a of answers) {
    const cat = questionById.get(a.questionId)?.category
    perCat.set(`${a.friendId}|${cat}`, (perCat.get(`${a.friendId}|${cat}`) ?? 0) + 1)
    perFriend.set(a.friendId, (perFriend.get(a.friendId) ?? 0) + 1)
  }

  const candidates = friends.flatMap((f) =>
    askableQuestions
      .filter((q) => !answered.has(`${f.id}|${q.id}`) && !blocked.has(`${f.id}|${q.id}`))
      .map((q) => ({ friendId: f.id, questionId: q.id, cat: q.category, r: rand() })),
  )

  const picked: { friendId: string; questionId: string }[] = []
  const pickedFriend = new Map<string, number>()
  const pickedCat = new Map<string, number>()
  while (picked.length < count && candidates.length) {
    let best = 0
    let bestScore = Infinity
    candidates.forEach((c, i) => {
      const score =
        (perCat.get(`${c.friendId}|${c.cat}`) ?? 0) + (pickedCat.get(`${c.friendId}|${c.cat}`) ?? 0) * 2 +
        (perFriend.get(c.friendId) ?? 0) * 0.05 + (pickedFriend.get(c.friendId) ?? 0) * 0.5 + c.r * 0.4
      if (score < bestScore) {
        bestScore = score
        best = i
      }
    })
    const [c] = candidates.splice(best, 1)
    picked.push({ friendId: c!.friendId, questionId: c!.questionId })
    pickedFriend.set(c!.friendId, (pickedFriend.get(c!.friendId) ?? 0) + 1)
    pickedCat.set(`${c!.friendId}|${c!.cat}`, (pickedCat.get(`${c!.friendId}|${c!.cat}`) ?? 0) + 1)
  }
  return picked
}

/** Today's questions that are still valid (friend and question exist), and the ones not yet handled. */
export function dailyProgress(log: DailyLog | undefined, friends: Friend[]) {
  const planned = (log?.planned ?? []).filter((p) => friends.some((f) => f.id === p.friendId) && questionById.has(p.questionId))
  const handled = new Set((log?.entries ?? []).map((e) => `${e.friendId}|${e.questionId}`))
  const todo = planned.filter((p) => !handled.has(`${p.friendId}|${p.questionId}`))
  return { planned, todo, done: planned.length - todo.length }
}
