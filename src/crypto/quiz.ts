// Quiz encryption (CLAUDE.md §6 Phase 2). A quiz is encrypted with a random 256-bit quiz key that only ever lives in
// the share link's #fragment (browsers never send it to the server) and in the owner's encrypted vault.
import { type Sealed, importAesKey, openJson, randomBytes, sealJson } from './aes'
import { fromBase64Url, toBase64Url } from './encoding'

export class InvalidQuizKeyError extends Error {
  constructor() {
    super('This quiz link is incomplete or damaged. Ask your friend to send it again.')
    this.name = 'InvalidQuizKeyError'
  }
}

/** What the friend sees. Everything here is readable only with the quiz key. */
export interface QuizContent {
  v: 1
  /** First name of the person asking, shown on the quiz page ("who is asking"). */
  askerName: string
  questions: { id: string; text: string; answerType: 'short_text' | 'choice' | 'scale' | 'yes_no'; options?: string[] }[]
}

export interface QuizResponsePayload {
  v: 1
  answers: { questionId: string; value: string }[]
}

export interface QuizKey {
  key: CryptoKey
  /** base64url of the 32 raw bytes: what goes into the link and the vault. */
  encoded: string
}

export async function generateQuizKey(): Promise<QuizKey> {
  const raw = randomBytes(32)
  return { key: await importAesKey(raw), encoded: toBase64Url(raw) }
}

export async function importQuizKey(encoded: string): Promise<CryptoKey> {
  let raw: Uint8Array<ArrayBuffer>
  try {
    raw = fromBase64Url(encoded.trim())
  } catch {
    throw new InvalidQuizKeyError()
  }
  if (raw.length !== 32) throw new InvalidQuizKeyError()
  return importAesKey(raw)
}

// The quiz id and (for responses) the response id are bound to the ciphertext, so documents can't be swapped
// between quizzes or between friends undetected.
const quizAad = (quizId: string) => `knowthem:quiz:v1:${quizId}`
const responseAad = (quizId: string, responseId: string) => `knowthem:quiz-response:v1:${quizId}:${responseId}`

export const encryptQuiz = (key: CryptoKey, quizId: string, content: QuizContent): Promise<Sealed> =>
  sealJson(key, content, quizAad(quizId))

export const decryptQuiz = (key: CryptoKey, quizId: string, sealed: Sealed): Promise<QuizContent> =>
  openJson<QuizContent>(key, sealed, quizAad(quizId))

export const encryptQuizResponse = (key: CryptoKey, quizId: string, responseId: string, payload: QuizResponsePayload): Promise<Sealed> =>
  sealJson(key, payload, responseAad(quizId, responseId))

export const decryptQuizResponse = (key: CryptoKey, quizId: string, responseId: string, sealed: Sealed): Promise<QuizResponsePayload> =>
  openJson<QuizResponsePayload>(key, sealed, responseAad(quizId, responseId))
