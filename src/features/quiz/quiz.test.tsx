import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/react'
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

import { QuizBuilder } from './QuizBuilder'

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
