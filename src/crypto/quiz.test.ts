import { describe, expect, it } from 'vitest'
import {
  DecryptError, InvalidQuizKeyError, type QuizContent, decryptQuiz, decryptQuizResponse, encryptQuiz, encryptQuizResponse,
  generateQuizKey, importQuizKey,
} from '.'

const content: QuizContent = {
  v: 1, askerName: 'Sam',
  questions: [{ id: 'q1', text: "What's their favourite film?", answerType: 'short_text' }],
}
const answers = { v: 1 as const, answers: [{ questionId: 'q1', value: 'Spirited Away' }] }

describe('quiz key', () => {
  it('is 256 bits, random, and survives the link round trip', async () => {
    const a = await generateQuizKey(), b = await generateQuizKey()
    expect(a.encoded).not.toBe(b.encoded)
    expect(a.encoded).toMatch(/^[A-Za-z0-9_-]{43}$/) // 32 bytes of base64url, no padding
    const sealed = await encryptQuiz(a.key, 'quiz1', content)
    const reopened = await importQuizKey(a.encoded) // what the friend's browser does with the #fragment
    expect(await decryptQuiz(reopened, 'quiz1', sealed)).toEqual(content)
  })

  it('is not extractable', async () => {
    const { key } = await generateQuizKey()
    expect(key.extractable).toBe(false)
  })

  it.each([['empty', ''], ['too short', 'abc'], ['not base64url', '!!!!'], ['wrong length', 'A'.repeat(44)]])(
    'rejects a damaged key (%s)', async (_, bad) => {
      await expect(importQuizKey(bad)).rejects.toBeInstanceOf(InvalidQuizKeyError)
    })
})

describe('quiz encryption', () => {
  it('round-trips and never contains the plaintext', async () => {
    const { key } = await generateQuizKey()
    const sealed = await encryptQuiz(key, 'quiz1', content)
    expect(JSON.stringify(sealed)).not.toMatch(/film|Sam|short_text/)
    expect(await decryptQuiz(key, 'quiz1', sealed)).toEqual(content)
  })

  it('fails with the wrong key', async () => {
    const sealed = await encryptQuiz((await generateQuizKey()).key, 'quiz1', content)
    await expect(decryptQuiz((await generateQuizKey()).key, 'quiz1', sealed)).rejects.toBeInstanceOf(DecryptError)
  })

  it('fails when ciphertext or IV is tampered with', async () => {
    const { key } = await generateQuizKey()
    const sealed = await encryptQuiz(key, 'quiz1', content)
    const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1)
    await expect(decryptQuiz(key, 'quiz1', { ...sealed, ciphertext: flip(sealed.ciphertext) })).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptQuiz(key, 'quiz1', { ...sealed, iv: flip(sealed.iv) })).rejects.toBeInstanceOf(DecryptError)
  })

  it('cannot be moved to a different quiz id', async () => {
    const { key } = await generateQuizKey()
    const sealed = await encryptQuiz(key, 'quiz1', content)
    await expect(decryptQuiz(key, 'quiz2', sealed)).rejects.toBeInstanceOf(DecryptError)
  })

  it('never reuses an IV', async () => {
    const { key } = await generateQuizKey()
    const ivs = new Set<string>()
    for (let i = 0; i < 200; i++) ivs.add((await encryptQuiz(key, 'quiz1', content)).iv)
    for (let i = 0; i < 200; i++) ivs.add((await encryptQuizResponse(key, 'quiz1', 'u', answers)).iv)
    expect(ivs.size).toBe(400)
  })
})

describe('quiz responses', () => {
  it('round-trip with the quiz key and hide the answers', async () => {
    const { key } = await generateQuizKey()
    const sealed = await encryptQuizResponse(key, 'quiz1', 'friend-uid', answers)
    expect(JSON.stringify(sealed)).not.toMatch(/Spirited|q1/)
    expect(await decryptQuizResponse(key, 'quiz1', 'friend-uid', sealed)).toEqual(answers)
  })

  it("are bound to their quiz and to the friend's id (no swapping between friends or quizzes)", async () => {
    const { key } = await generateQuizKey()
    const sealed = await encryptQuizResponse(key, 'quiz1', 'friend-a', answers)
    await expect(decryptQuizResponse(key, 'quiz1', 'friend-b', sealed)).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptQuizResponse(key, 'quiz2', 'friend-a', sealed)).rejects.toBeInstanceOf(DecryptError)
  })

  it('cannot be opened with the wrong key, and a response is not a quiz', async () => {
    const a = await generateQuizKey()
    const sealed = await encryptQuizResponse(a.key, 'quiz1', 'u', answers)
    await expect(decryptQuizResponse((await generateQuizKey()).key, 'quiz1', 'u', sealed)).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptQuiz(a.key, 'quiz1', sealed)).rejects.toBeInstanceOf(DecryptError)
  })
})
