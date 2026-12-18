import { describe, expect, it } from 'vitest'
import type { Answer, Comparison, Friend, Outcome } from '../types'
import { MIN_CHECKED, knowledge, rankFriends } from './knowledge'
import { categories, questions } from './questions'

const cmp = (friendId: string, outcome: Outcome | null, myConfidence: Comparison['myConfidence'] = 3, n = Math.random()): Comparison => ({
  id: String(n), friendId, questionId: 'q', quizId: 'z', quizAnswerId: 'a', myValue: 'a', mySource: 'my_guess', myConfidence, theirValue: 'b', outcome, auto: false, createdAt: 1,
})
const friend = (id: string, name = id): Friend => ({ id, name, customFields: [], createdAt: 0 })
const ans = (friendId: string, categoriesCount: number): Answer[] =>
  categories.slice(0, categoriesCount).map((c) => ({ id: `${friendId}-${c}`, friendId, questionId: questions.find((q) => q.category === c)!.id, value: 'x', source: 'my_guess', confidence: 3, recordedAt: 1, lastConfirmedAt: 1 }))

describe('knowledge accuracy', () => {
  it('is null until enough guesses are checked, and exposes the counts', () => {
    const k = knowledge('a', [], [cmp('a', 'right'), cmp('a', 'wrong'), cmp('a', null)])
    expect(MIN_CHECKED).toBe(3)
    expect(k).toMatchObject({ accuracy: null, checked: 2, right: 1, wrong: 1, pending: 1 })
  })

  it('counts right as 1, partly as a half and wrong as 0 when I was equally sure', () => {
    const k = knowledge('a', [], [cmp('a', 'right'), cmp('a', 'partly'), cmp('a', 'wrong'), cmp('a', 'right')])
    expect(k.accuracy).toBeCloseTo((1 + 0.5 + 0 + 1) / 4)
  })

  it('weights each guess by how sure I was: a confident miss costs more than an unsure one', () => {
    const confidentMiss = knowledge('a', [], [cmp('a', 'right', 1), cmp('a', 'right', 1), cmp('a', 'wrong', 5)]).accuracy!
    const unsureMiss = knowledge('a', [], [cmp('a', 'right', 5), cmp('a', 'right', 5), cmp('a', 'wrong', 1)]).accuracy!
    expect(confidentMiss).toBeCloseTo(2 / 7)
    expect(unsureMiss).toBeCloseTo(10 / 11)
    expect(unsureMiss).toBeGreaterThan(confidentMiss)
  })

  it('ignores pending comparisons and other friends', () => {
    const k = knowledge('a', [], [cmp('a', 'right'), cmp('a', 'right'), cmp('a', 'right'), cmp('a', null), cmp('b', 'wrong'), cmp('b', 'wrong')])
    expect(k.accuracy).toBe(1)
    expect(k.checked).toBe(3)
  })

  it('reports coverage separately, never blended in', () => {
    const k = knowledge('a', ans('a', 4), [cmp('a', 'wrong'), cmp('a', 'wrong'), cmp('a', 'wrong')])
    expect(k.accuracy).toBe(0)
    expect(k.coverage).toMatchObject({ categoriesCovered: 4, categoriesTotal: categories.length })
  })
})

describe('ranking', () => {
  const three = (id: string, outcome: Outcome) => [cmp(id, outcome), cmp(id, outcome), cmp(id, outcome)]
  it('puts friends with a score first, best accuracy on top, then the rest by coverage', () => {
    const friends = [friend('low'), friend('top'), friend('wide'), friend('thin'), friend('tie1', 'Amy'), friend('tie2', 'Zed')]
    const answers = [...ans('wide', 9), ...ans('thin', 2), ...ans('tie1', 3), ...ans('tie2', 3), ...ans('top', 1)]
    const comparisons = [...three('top', 'right'), ...three('low', 'wrong'), ...three('tie1', 'partly'), ...three('tie2', 'partly')]
    expect(rankFriends(friends, answers, comparisons).map((r) => r.friend.id)).toEqual(['top', 'tie1', 'tie2', 'low', 'wide', 'thin'])
  })
  it('ties on accuracy are broken by coverage', () => {
    const friends = [friend('a'), friend('b')]
    const comparisons = [...three('a', 'right'), ...three('b', 'right')]
    expect(rankFriends(friends, ans('b', 5), comparisons).map((r) => r.friend.id)).toEqual(['b', 'a'])
  })
})
