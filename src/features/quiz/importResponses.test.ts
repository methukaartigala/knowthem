import { beforeEach, expect, it, vi } from 'vitest'
import { createVault, encryptQuizResponse, generateQuizKey } from '../../crypto'
import { useData } from '../../store/data'
import { localdb } from '../../store/localdb'
import type { Answer, Quiz } from '../../types'

vi.mock('../../firebase/app', () => ({ getDb: () => ({}) }))
vi.mock('../../firebase/quizRepo', () => ({ listResponses: vi.fn(async () => []), deleteQuiz: vi.fn() }))
vi.mock('../../firebase/repo', () => ({ putRecord: vi.fn(), deleteRecord: vi.fn(), listRecords: vi.fn(async () => []) }))

import * as quizRepo from '../../firebase/quizRepo'
import { importQuizResponses } from './importResponses'

// favour-01 free text · favour-25 choice · food-21 yes/no · food-25 scale
const QS = ['favour-01', 'favour-25', 'food-21', 'food-25', 'favour-02']
let key: CryptoKey, quiz: Quiz

const mine = (questionId: string, value: string, over: Partial<Answer> = {}): Answer => ({
  id: `mine-${questionId}`, friendId: 'f1', questionId, value, source: 'my_guess', confidence: 4, recordedAt: 1, lastConfirmedAt: 1, ...over,
})
const respond = async (uid: string, answers: { questionId: string; value: string }[], qid = quiz.id) => ({
  id: uid, createdAt: 1, ...(await encryptQuizResponse(key, qid, uid, { v: 1, answers })),
})
const serve = (...r: Awaited<ReturnType<typeof respond>>[]) => vi.mocked(quizRepo.listResponses).mockResolvedValue(r)
const state = () => useData.getState()

beforeEach(async () => {
  vi.clearAllMocks()
  await localdb.clearAll()
  state().clear()
  await state().load('u1', (await createVault('test passphrase', 1000)).dek)
  await state().put('friend', { id: 'f1', name: 'Kasun Perera', customFields: [], createdAt: 0 })
  const k = await generateQuizKey()
  key = k.key
  quiz = { id: 'quiz-1', friendId: 'f1', questionIds: QS, key: k.encoded, createdAt: Date.now(), expiresAt: Date.now() + 1e9, closed: false, importedResponseIds: [] }
  await state().put('quiz', quiz)
  for (const a of [mine('favour-01', 'Spirited Away'), mine('favour-25', 'Mornings'), mine('food-21', 'Yes'), mine('food-25', '4')]) await state().put('answer', a)
})

it("saves the friend's answers as source quiz with confidence 5 and compares them with mine", async () => {
  serve(await respond('anon1', [
    { questionId: 'favour-01', value: 'Princess Mononoke' }, // free text, different → I mark it
    { questionId: 'favour-25', value: 'Evenings' },          // choice, wrong
    { questionId: 'food-21', value: 'yes' },                 // yes/no, right
    { questionId: 'food-25', value: '5' },                   // scale, one off
    { questionId: 'favour-02', value: 'Alien' },             // I never answered this one: no comparison
  ]))
  const r = await importQuizResponses()
  expect(r).toEqual({ responses: 1, answers: 5, toMark: 1, skipped: 0 })

  const quizAnswers = state().answers.filter((a) => a.source === 'quiz')
  expect(quizAnswers).toHaveLength(5)
  expect(quizAnswers.every((a) => a.confidence === 5 && a.friendId === 'f1')).toBe(true)
  expect(quizAnswers.find((a) => a.questionId === 'favour-01')!.value).toBe('Princess Mononoke')

  const out = Object.fromEntries(state().comparisons.map((c) => [c.questionId, c]))
  expect(Object.keys(out).sort()).toEqual(['favour-01', 'favour-25', 'food-21', 'food-25'])
  expect(out['favour-01']).toMatchObject({ outcome: null, auto: false, myValue: 'Spirited Away', theirValue: 'Princess Mononoke', mySource: 'my_guess', myConfidence: 4 })
  expect(out['favour-25']).toMatchObject({ outcome: 'wrong', auto: true })
  expect(out['food-21']).toMatchObject({ outcome: 'right', auto: true })
  expect(out['food-25']).toMatchObject({ outcome: 'partly', auto: true })
  expect(state().answers.find((a) => a.id === 'mine-favour-01')!.value).toBe('Spirited Away') // my own answer is untouched
})

it('imports each response only once', async () => {
  serve(await respond('anon1', [{ questionId: 'food-21', value: 'No' }]))
  await importQuizResponses()
  expect(state().quizzes[0]!.importedResponseIds).toEqual(['anon1'])
  const again = await importQuizResponses()
  expect(again).toEqual({ responses: 0, answers: 0, toMark: 0, skipped: 0 })
  expect(state().answers.filter((a) => a.source === 'quiz')).toHaveLength(1)
  expect(state().comparisons).toHaveLength(1)
})

it('ignores answers to questions the quiz did not ask, empty answers, and noise written without the key', async () => {
  const other = await generateQuizKey()
  serve(
    await respond('anon1', [{ questionId: 'family-01', value: 'not asked' }, { questionId: 'food-21', value: '   ' }, { questionId: 'nope', value: 'x' }]),
    { id: 'attacker', createdAt: 1, ...(await encryptQuizResponse(other.key, quiz.id, 'attacker', { v: 1, answers: [{ questionId: 'food-21', value: 'No' }] })) },
    { id: 'junk', createdAt: 1, iv: 'A'.repeat(16), ciphertext: 'zzzz' },
    await respond('swapped', [{ questionId: 'food-21', value: 'No' }], 'some-other-quiz'),
  )
  const r = await importQuizResponses()
  expect(r).toMatchObject({ responses: 1, answers: 0, skipped: 3 })
  expect(state().answers.filter((a) => a.source === 'quiz')).toHaveLength(0)
  expect(state().quizzes[0]!.importedResponseIds).toEqual(['anon1', 'attacker', 'junk', 'swapped']) // not retried
})

it("a second response from the same friend updates their answer instead of duplicating it", async () => {
  serve(await respond('anon1', [{ questionId: 'food-21', value: 'No' }]))
  await importQuizResponses()
  serve(await respond('anon1', [{ questionId: 'food-21', value: 'No' }]), await respond('anon2', [{ questionId: 'food-21', value: 'Yes' }]))
  await importQuizResponses()
  const theirs = state().answers.filter((a) => a.source === 'quiz')
  expect(theirs).toHaveLength(1)
  expect(theirs[0]!.value).toBe('Yes')
  expect(state().comparisons).toHaveLength(1)
  expect(state().comparisons[0]).toMatchObject({ theirValue: 'Yes', outcome: 'right' })
})

it('keeps my own marking when nothing they said changed', async () => {
  serve(await respond('anon1', [{ questionId: 'favour-01', value: 'Princess Mononoke' }]))
  await importQuizResponses()
  await state().put('comparison', { ...state().comparisons[0]!, outcome: 'partly' })
  serve(await respond('anon1', [{ questionId: 'favour-01', value: 'Princess Mononoke' }]), await respond('anon2', [{ questionId: 'favour-01', value: 'Princess Mononoke' }]))
  await importQuizResponses()
  expect(state().comparisons[0]!.outcome).toBe('partly')
})

it('looks one last time at a closed quiz, then stops asking the server', async () => {
  await state().put('quiz', { ...quiz, closed: true })
  serve(await respond('late', [{ questionId: 'food-21', value: 'No' }]))
  await importQuizResponses()
  expect(state().quizzes[0]).toMatchObject({ checkedAfterEnd: true, importedResponseIds: ['late'] })
  expect(quizRepo.listResponses).toHaveBeenCalledTimes(1)
  await importQuizResponses()
  expect(quizRepo.listResponses).toHaveBeenCalledTimes(1)
})

it('concurrent callers share one run', async () => {
  serve(await respond('anon1', [{ questionId: 'food-21', value: 'No' }]))
  const [a, b] = await Promise.all([importQuizResponses(), importQuizResponses()])
  expect(a).toBe(b)
  expect(quizRepo.listResponses).toHaveBeenCalledTimes(1)
})
