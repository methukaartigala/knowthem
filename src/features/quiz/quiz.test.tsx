import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { createVault, decryptQuiz, importQuizKey } from '../../crypto'
import { localdb } from '../../store/localdb'
import { useData } from '../../store/data'
import { useSession } from '../../store/session'

const created: { id: string; doc: Record<string, unknown> }[] = []
vi.mock('../../firebase/app', () => ({ getDb: () => ({}), getQuizDb: () => ({}), getAuthInstance: () => ({}), getQuizAuthInstance: () => ({}) }))
vi.mock('../../firebase/quizRepo', () => ({
  createQuiz: vi.fn(async (_db: unknown, id: string, doc: Record<string, unknown>) => { created.push({ id, doc }) }),
  closeQuiz: vi.fn(async () => {}),
  deleteQuiz: vi.fn(async () => {}),
  getQuiz: vi.fn(async () => null),
  listResponses: vi.fn(async () => []),
  submitResponse: vi.fn(async () => {}),
  deleteAllQuizzes: vi.fn(async () => {}),
}))
vi.mock('../../firebase/repo', () => ({
  putRecord: vi.fn(async () => {}), deleteRecord: vi.fn(async () => {}), listRecords: vi.fn(async () => []), getVaultMeta: vi.fn(), setVaultMeta: vi.fn(),
}))

import * as quizRepo from '../../firebase/quizRepo'
import { QuizBuilder } from './QuizBuilder'
import { QuizDetail } from './QuizDetail'
import { FriendDetail } from '../friends/FriendDetail'

const friend = { id: 'f1', name: 'Kasun Perera', customFields: [], createdAt: 0 }

beforeEach(async () => {
  created.length = 0
  await localdb.clearAll()
  useData.getState().clear()
  await useData.getState().load('u1', (await createVault('test passphrase', 1000)).dek)
  useSession.setState({ user: { uid: 'u1', displayName: 'Sam Example', email: 's@example.com' } })
  await useData.getState().put('friend', friend)
})

// Role queries over ~300 rows are very slow in jsdom, so find the question rows directly.
const rows = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('button[role="checkbox"][aria-checked]')]

const renderBuilder = () =>
  render(
    <MemoryRouter initialEntries={['/friends/f1/quiz/new']}>
      <Routes>
        <Route path="/friends/:id/quiz/new" element={<QuizBuilder />} />
        <Route path="/quizzes/:quizId" element={<p>quiz page</p>} />
      </Routes>
    </MemoryRouter>,
  )

it('needs 5–20 questions, then creates an encrypted quiz and keeps the key only in my vault', async () => {
  const user = userEvent.setup()
  const { container } = renderBuilder()
  const create = screen.getByText('Create quiz link')
  expect(create).toBeDisabled()
  const boxes = rows(container)
  for (const b of boxes.slice(0, 4)) await user.click(b)
  expect(create).toBeDisabled()
  expect(screen.getByText(/4 of 20 selected · at least 5/)).toBeInTheDocument()
  await user.click(boxes[4]!)
  expect(create).toBeEnabled()
  await user.click(create)

  await screen.findByText('quiz page')
  expect(created).toHaveLength(1)
  const { id, doc } = created[0]!
  // Server document: ciphertext plus the few plaintext fields the rules need. No questions, names or key.
  expect(Object.keys(doc).sort()).toEqual(['ciphertext', 'createdAt', 'expiresAt', 'iv', 'open', 'ownerUid'])
  expect(JSON.stringify(doc)).not.toMatch(/favourite|Sam|Kasun/i)
  expect(doc.ownerUid).toBe('u1')
  expect(doc.expiresAt as number - (doc.createdAt as number)).toBe(14 * 86_400_000)

  // My vault has the quiz record with the key, and that key opens the server document.
  const quiz = useData.getState().quizzes[0]!
  expect(quiz).toMatchObject({ id, friendId: 'f1', closed: false, importedResponseIds: [] })
  expect(quiz.questionIds).toHaveLength(5)
  const content = await decryptQuiz(await importQuizKey(quiz.key), id, doc as never)
  expect(content.askerName).toBe('Sam')
  expect(content.questions.map((q) => q.id)).toEqual(quiz.questionIds)
}, 30_000)

it('stops at 20 questions', async () => {
  const user = userEvent.setup()
  const { container } = renderBuilder()
  const boxes = rows(container)
  for (const b of boxes.slice(0, 21)) if (!b.disabled) await user.click(b)
  expect(screen.getByText('20 of 20 selected')).toBeInTheDocument()
  expect(boxes[20]).toBeDisabled()
}, 30_000)

it('hides sensitive questions until I ask for them', async () => {
  const user = userEvent.setup()
  renderBuilder()
  expect(screen.queryByText('Sensitive')).not.toBeInTheDocument()
  await user.click(screen.getByLabelText(/Include sensitive questions/))
  await waitFor(() => expect(screen.getAllByText('Sensitive').length).toBeGreaterThan(0))
  expect(screen.getByText(/only ever stored when Kasun gives them/)).toBeInTheDocument()
})

// ── share sheet ─────────────────────────────────────────────────────────────────────────────────────────────────
const seedQuiz = (over: object = {}) => {
  const quiz = {
    id: 'quiz-1', friendId: 'f1', questionIds: ['favour-01', 'favour-02', 'favour-03', 'favour-04', 'favour-05'], key: 'K'.repeat(43),
    createdAt: Date.now(), expiresAt: Date.now() + 5 * 86_400_000, closed: false, importedResponseIds: [], ...over,
  }
  return useData.getState().put('quiz', quiz)
}
const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={['/quizzes/quiz-1']}>
      <Routes>
        <Route path="/quizzes/:quizId" element={<QuizDetail />} />
        <Route path="/friends/:id" element={<FriendDetail />} />
      </Routes>
    </MemoryRouter>,
  )

it('shows the share link with the key in the #fragment, and copies it', async () => {
  await seedQuiz()
  const user = userEvent.setup()
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  renderDetail()
  const link = `${location.origin}/q/quiz-1#${'K'.repeat(43)}`
  expect(screen.getByTestId('quiz-link')).toHaveTextContent(link)
  expect(screen.getByText('Open · 5 days left')).toBeInTheDocument()
  await user.click(screen.getByText('Copy link'))
  expect(writeText).toHaveBeenCalledWith(link)
  expect(await screen.findByText('Copied')).toBeInTheDocument()
})

it('closing the quiz closes it on the server, keeps it in my vault, and hides the link', async () => {
  await seedQuiz()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderDetail()
  await userEvent.click(screen.getByText('Close quiz'))
  await waitFor(() => expect(useData.getState().quizzes[0]!.closed).toBe(true))
  expect(quizRepo.closeQuiz).toHaveBeenCalledWith(expect.anything(), 'quiz-1')
  expect(screen.queryByTestId('quiz-link')).not.toBeInTheDocument()
  expect(screen.getByText('Closed')).toBeInTheDocument()
})

it('an expired quiz shows as expired with no link to share', async () => {
  await seedQuiz({ expiresAt: Date.now() - 1000 })
  renderDetail()
  expect(screen.getByText('Expired')).toBeInTheDocument()
  expect(screen.queryByTestId('quiz-link')).not.toBeInTheDocument()
  expect(screen.queryByText('Close quiz')).not.toBeInTheDocument()
})

it('deleting removes it from the server and my vault', async () => {
  await seedQuiz()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderDetail()
  await userEvent.click(screen.getByText('Delete quiz'))
  await waitFor(() => expect(useData.getState().quizzes).toHaveLength(0))
  expect(quizRepo.deleteQuiz).toHaveBeenCalledWith(expect.anything(), 'quiz-1')
})

it("the friend's profile lists their quizzes and deleting the friend deletes them too", async () => {
  await seedQuiz()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(
    <MemoryRouter initialEntries={['/friends/f1']}>
      <Routes><Route path="/friends/:id" element={<FriendDetail />} /><Route path="/" element={<p>home</p>} /></Routes>
    </MemoryRouter>,
  )
  expect(screen.getByText(/Quiz · 5 questions/)).toBeInTheDocument()
  expect(screen.getByText(/Send Kasun a quiz/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Details' }))
  await userEvent.click(screen.getByText('Delete friend'))
  await screen.findByText('home')
  expect(useData.getState().quizzes).toHaveLength(0)
  expect(quizRepo.deleteQuiz).toHaveBeenCalledWith(expect.anything(), 'quiz-1')
})

it('"Check for answers" brings in what the friend sent and says so', async () => {
  await seedQuiz()
  const { generateQuizKey, encryptQuizResponse } = await import('../../crypto')
  const k = await generateQuizKey()
  await useData.getState().put('quiz', { ...useData.getState().quizzes[0]!, key: k.encoded })
  vi.mocked(quizRepo.listResponses).mockResolvedValue([
    { id: 'anon1', createdAt: 1, ...(await encryptQuizResponse(k.key, 'quiz-1', 'anon1', { v: 1, answers: [{ questionId: 'favour-01', value: 'Spirited Away' }, { questionId: 'favour-02', value: 'Lost' }] })) },
  ])
  renderDetail()
  expect(screen.getByText("Kasun hasn't answered yet.")).toBeInTheDocument()
  await userEvent.click(screen.getByText('Check for answers'))
  expect(await screen.findByText('Got 2 new answers from Kasun.')).toBeInTheDocument()
  expect(screen.getByText('Kasun answered 2 of 5 questions.')).toBeInTheDocument()
  await userEvent.click(screen.getByText('Check for answers'))
  expect(await screen.findByText('No new answers yet.')).toBeInTheDocument()
})

// ── comparison view ─────────────────────────────────────────────────────────────────────────────────────────────
import { QuizResults } from './QuizResults'

const cmp = (questionId: string, myValue: string, theirValue: string, outcome: 'right' | 'partly' | 'wrong' | null, auto: boolean) => ({
  id: `c-${questionId}`, friendId: 'f1', questionId, quizId: 'quiz-1', quizAnswerId: `qa-${questionId}`, myValue, mySource: 'my_guess' as const,
  myConfidence: 4 as const, theirValue, outcome, auto, createdAt: 1,
})
const renderResults = () =>
  render(
    <MemoryRouter initialEntries={['/quizzes/quiz-1/results']}>
      <Routes><Route path="/quizzes/:quizId/results" element={<QuizResults />} /></Routes>
    </MemoryRouter>,
  )

it('results: puts my answer next to theirs, asks me to mark free text, and saves my call', async () => {
  await seedQuiz({ importedResponseIds: ['anon1'] })
  await useData.getState().put('comparison', cmp('favour-01', 'Spirited Away', 'Princess Mononoke', null, false))
  await useData.getState().put('comparison', cmp('food-21', 'Yes', 'No', 'wrong', true))
  await useData.getState().put('comparison', cmp('favour-02', 'Lost', 'Lost', 'right', true))
  await useData.getState().put('answer', { id: 'qa-new', friendId: 'f1', questionId: 'favour-03', value: 'Dune', source: 'quiz', confidence: 5, recordedAt: 1, lastConfirmedAt: 1 })
  const user = userEvent.setup()
  renderResults()

  expect(screen.getByText('1 waiting for you to mark.')).toBeInTheDocument()
  const pending = screen.getByRole('region', { name: 'Needs your call' })
  expect(pending).toHaveTextContent('Spirited Away')
  expect(pending).toHaveTextContent('Princess Mononoke')
  expect(screen.getByRole('region', { name: 'Checked' })).toHaveTextContent('Decided automatically')
  expect(screen.getByRole('region', { name: 'New to you' })).toHaveTextContent('Dune')

  await user.click(within(pending).getByRole('radio', { name: 'Partly' }))
  expect(useData.getState().comparisons.find((c) => c.questionId === 'favour-01')).toMatchObject({ outcome: 'partly', auto: false })
  expect(await screen.findByText('Everything is checked.')).toBeInTheDocument()
})

it('results: I can overrule an automatic call', async () => {
  await seedQuiz({ importedResponseIds: ['anon1'] })
  await useData.getState().put('comparison', cmp('food-21', 'Yes', 'No', 'wrong', true))
  renderResults()
  await userEvent.click(screen.getByRole('radio', { name: 'Right' }))
  expect(useData.getState().comparisons[0]).toMatchObject({ outcome: 'right', auto: false })
  expect(screen.getByText('Marked by you.')).toBeInTheDocument()
})

it('results: says so before the friend has answered', async () => {
  await seedQuiz()
  renderResults()
  expect(screen.getByText(/hasn't answered yet/)).toBeInTheDocument()
})
