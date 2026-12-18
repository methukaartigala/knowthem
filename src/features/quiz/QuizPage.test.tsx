import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { type QuizContent, decryptQuizResponse, encryptQuiz, generateQuizKey } from '../../crypto'

vi.mock('../../firebase/app', () => ({ getQuizDb: () => ({ quizDb: true }), getDb: () => ({}), getAuthInstance: () => ({}), getQuizAuthInstance: () => ({}) }))
vi.mock('../../firebase/auth', () => ({ signInQuizTaker: vi.fn(async () => 'anon-friend') }))
vi.mock('../../firebase/quizRepo', () => ({ getQuiz: vi.fn(), submitResponse: vi.fn(async () => {}) }))

import * as quizRepo from '../../firebase/quizRepo'
import { QuizPage, quizIdFromPath } from './QuizPage'

const content: QuizContent = {
  v: 1, askerName: 'Sam',
  questions: [
    { id: 'q1', text: "What's their favourite film?", answerType: 'short_text' },
    { id: 'q2', text: 'Do they like mornings?', answerType: 'yes_no' },
    { id: 'q3', text: 'Tea or coffee?', answerType: 'choice', options: ['Tea', 'Coffee'] },
  ],
}

let key: CryptoKey, encoded: string
async function openLink(opts: { hash?: string; quizId?: string; exists?: boolean } = {}) {
  const sealed = await encryptQuiz(key, 'quiz-1', content)
  vi.mocked(quizRepo.getQuiz).mockResolvedValue(opts.exists === false ? null : { ...sealed, ownerUid: 'o', createdAt: 1, expiresAt: Date.now() + 1e9, open: true })
  history.pushState({}, '', `/q/${opts.quizId ?? 'quiz-1'}${opts.hash ?? '#' + encoded}`)
  return render(<QuizPage />)
}

beforeEach(async () => {
  vi.clearAllMocks()
  localStorage.clear()
  ;({ key, encoded } = await generateQuizKey())
})

it('reads the quiz id from the path', () => {
  expect(quizIdFromPath('/q/abc-123')).toBe('abc-123')
  expect(quizIdFromPath('/friends/x')).toBe('')
})

it('explains who is asking and what happens to the answers, then asks one question at a time', async () => {
  const user = userEvent.setup()
  await openLink()
  expect(await screen.findByText('Sam would like to know you better')).toBeInTheDocument()
  expect(screen.getByText(/scrambled on your phone with a key that only Sam has/)).toBeInTheDocument()
  expect(screen.getByText(/send your answers once/)).toBeInTheDocument()
  await user.click(screen.getByText('Start'))
  expect(screen.getByText("What's their favourite film?")).toBeInTheDocument()
  expect(screen.getByText('Next')).toBeDisabled() // needs an answer, or "Prefer not to say"
})

it('encrypts the answers with the quiz key and sends them once, under the friend\'s own id', async () => {
  const user = userEvent.setup()
  await openLink()
  await user.click(await screen.findByText('Start'))
  await user.type(screen.getByLabelText('Your answer'), 'Spirited Away')
  await user.click(screen.getByText('Next'))
  await user.click(screen.getByText('Prefer not to say')) // skip q2
  await user.click(screen.getByText('Coffee'))
  await user.click(screen.getByText('Send my answers'))
  expect(await screen.findByText('Thank you!')).toBeInTheDocument()

  expect(quizRepo.submitResponse).toHaveBeenCalledTimes(1)
  const [db, quizId, uid, sealed] = vi.mocked(quizRepo.submitResponse).mock.calls[0]!
  expect(db).toEqual({ quizDb: true }) // the separate quiz-taker app, not the owner's session
  expect([quizId, uid]).toEqual(['quiz-1', 'anon-friend'])
  expect(JSON.stringify(sealed)).not.toMatch(/Spirited|Coffee/) // ciphertext only
  expect(JSON.stringify(vi.mocked(quizRepo.submitResponse).mock.calls)).not.toContain(encoded) // the key is never sent
  expect(await decryptQuizResponse(key, 'quiz-1', 'anon-friend', sealed)).toEqual({
    v: 1, answers: [{ questionId: 'q1', value: 'Spirited Away' }, { questionId: 'q3', value: 'Coffee' }],
  })
  // The quiz is looked up by id only: the key stays in the browser.
  expect(vi.mocked(quizRepo.getQuiz).mock.calls[0]![1]).toBe('quiz-1')
})

it('lets me go back and change an answer before sending', async () => {
  const user = userEvent.setup()
  await openLink()
  await user.click(await screen.findByText('Start'))
  await user.type(screen.getByLabelText('Your answer'), 'Alien')
  await user.click(screen.getByText('Next'))
  await user.click(screen.getByLabelText('Previous question'))
  expect(screen.getByLabelText('Your answer')).toHaveValue('Alien')
})

it('will not send when every question was skipped', async () => {
  const user = userEvent.setup()
  await openLink()
  await user.click(await screen.findByText('Start'))
  for (let n = 0; n < 3; n++) await user.click(screen.getByText('Prefer not to say'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Answer at least one question')
  expect(quizRepo.submitResponse).not.toHaveBeenCalled()
})

it('shows an error and stays put when the server refuses a second send', async () => {
  const user = userEvent.setup()
  vi.mocked(quizRepo.submitResponse).mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }))
  await openLink()
  await user.click(await screen.findByText('Start'))
  await user.type(screen.getByLabelText('Your answer'), 'x')
  await user.click(screen.getByText('Next'))
  await user.click(screen.getByText('Yes'))
  await user.click(screen.getByText('Next'))
  await user.click(screen.getByText('Tea'))
  await user.click(screen.getByText('Send my answers'))
  expect(await screen.findByRole('alert')).toHaveTextContent(/already sent them, or the quiz was closed/)
  expect(screen.queryByText('Thank you!')).not.toBeInTheDocument()
})

it.each([['no key', ''], ['a short key', '#abc'], ['the wrong key', `#${'A'.repeat(43)}`]])('says the link is damaged with %s', async (_, hash) => {
  await openLink({ hash })
  expect(await screen.findByText("This link doesn't work")).toBeInTheDocument()
})

it('says so when the quiz is closed, expired or missing', async () => {
  await openLink({ exists: false })
  expect(await screen.findByText('This quiz is no longer open')).toBeInTheDocument()
})

it('shows the thank-you page straight away if this phone already sent its answers', async () => {
  localStorage.setItem('knowthem:quiz-sent:quiz-1', '1')
  await openLink()
  expect(await screen.findByText('Thank you!')).toBeInTheDocument()
  expect(screen.queryByText('Start')).not.toBeInTheDocument()
})
