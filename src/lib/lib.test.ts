import { ageLabel, formatBirthday, isStale, nextBirthday, parseBirthday } from './dates'
import { pickDailyQuestions } from './daily'
import { coverage } from './knowledge'
import { askableQuestions, categories, questions } from './questions'
import { dataUrlBytes } from './photo'
import type { Answer, DailyLog, Friend } from '../types'

const F = (id: string): Friend => ({ id, name: id, customFields: [], createdAt: 0 })
const A = (friendId: string, questionId: string): Answer => ({
  id: friendId + questionId, friendId, questionId, value: 'x', source: 'my_guess', confidence: 3, recordedAt: 0, lastConfirmedAt: 0,
})

describe('question bank', () => {
  it('has ~300 unique questions across the 11 categories, some sensitive', () => {
    expect(questions.length).toBeGreaterThanOrEqual(290)
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length)
    expect(categories).toHaveLength(11)
    expect(questions.some((q) => q.sensitive)).toBe(true)
    for (const q of questions.filter((q) => q.answerType === 'choice')) expect(q.options?.length).toBeGreaterThan(1)
  })
})

describe('dates', () => {
  it('parses full and year-less birthdays', () => {
    expect(parseBirthday('1990-05-17')).toEqual({ year: 1990, month: 5, day: 17 })
    expect(parseBirthday('--05-17')).toEqual({ year: undefined, month: 5, day: 17 })
    expect(parseBirthday('nope')).toBeNull()
    expect(formatBirthday('--05-17')).toMatch(/17/)
  })
  it('finds the next birthday, today counts as 0 days', () => {
    expect(nextBirthday('1990-05-17', new Date(2026, 4, 17, 15))?.daysAway).toBe(0)
    const n = nextBirthday('1990-05-17', new Date(2026, 4, 18))!
    expect(n.daysAway).toBe(364)
    expect(n.turning).toBe(37)
  })
  it('handles 29 Feb in a non-leap year', () => {
    const n = nextBirthday('--02-29', new Date(2027, 0, 1))!
    expect([n.date.getMonth(), n.date.getDate()]).toEqual([1, 28])
  })
  it('flags answers older than 12 months as stale', () => {
    const now = Date.now()
    expect(isStale(now - 366 * 86_400_000, now)).toBe(true)
    expect(isStale(now - 100 * 86_400_000, now)).toBe(false)
    expect(ageLabel(now - 40 * 86_400_000, now)).toBe('1 month ago')
  })
})

describe('daily picker', () => {
  const base = { friends: [F('a'), F('b')], answers: [] as Answer[], logs: [] as DailyLog[], count: 5, date: '2026-03-01' }

  it('returns N unique, non-sensitive questions and is stable for the same day', () => {
    const p = pickDailyQuestions(base)
    expect(p).toHaveLength(5)
    expect(new Set(p.map((x) => x.friendId + x.questionId)).size).toBe(5)
    const sensitive = new Set(questions.filter((q) => q.sensitive).map((q) => q.id))
    expect(p.every((x) => !sensitive.has(x.questionId))).toBe(true)
    expect(pickDailyQuestions(base)).toEqual(p)
  })
  it('prefers the friend with the fewest answers', () => {
    const answers = askableQuestions.slice(0, 40).map((q) => A('a', q.id))
    const p = pickDailyQuestions({ ...base, answers, count: 4 })
    expect(p.filter((x) => x.friendId === 'b').length).toBeGreaterThanOrEqual(3)
  })
  it('never repeats answered questions', () => {
    const answers = askableQuestions.map((q) => A('a', q.id)).slice(0, askableQuestions.length - 1)
    const p = pickDailyQuestions({ ...base, friends: [F('a')], answers, count: 5 })
    expect(p).toEqual([{ friendId: 'a', questionId: askableQuestions.at(-1)!.id }])
  })
  it('respects skip (7 days) and don\'t-know (30 days) cooldowns', () => {
    const q = askableQuestions[0]!.id
    const mk = (result: 'skipped' | 'dont_know', date: string): DailyLog => ({ id: date, date, planned: [], entries: [{ friendId: 'a', questionId: q, result }] })
    const only = (logs: DailyLog[]) => pickDailyQuestions({ ...base, friends: [F('a')], logs, count: 400 }).some((x) => x.questionId === q)
    expect(only([mk('skipped', '2026-02-27')])).toBe(false)
    expect(only([mk('skipped', '2026-02-10')])).toBe(true)
    expect(only([mk('dont_know', '2026-02-10')])).toBe(false)
    expect(only([mk('dont_know', '2026-01-10')])).toBe(true)
  })
  it('returns nothing without friends', () => {
    expect(pickDailyQuestions({ ...base, friends: [] })).toEqual([])
  })
})

describe('coverage', () => {
  it('counts categories with at least one answer', () => {
    const [q1, q2] = [questions.find((q) => q.category === 'food')!, questions.find((q) => q.category === 'habits')!]
    const c = coverage('a', [A('a', q1.id), A('a', q2.id), A('b', q1.id)])
    expect([c.answered, c.categoriesCovered, c.categoriesTotal]).toEqual([2, 2, 11])
  })
})

describe('photo', () => {
  it('estimates data URL byte size', () => {
    expect(dataUrlBytes('data:image/jpeg;base64,AAAA')).toBe(3)
  })
})
