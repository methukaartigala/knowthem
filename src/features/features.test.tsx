import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createVault } from '../crypto'
import { localdb } from '../store/localdb'

vi.mock('../firebase/repo', () => ({ putRecord: vi.fn(), deleteRecord: vi.fn(), listRecords: vi.fn(async () => []) }))

import { useData } from '../store/data'
import { FriendDetail } from './friends/FriendDetail'
import { FriendForm } from './friends/FriendForm'
import { FriendList } from './friends/FriendList'
import { upcomingBirthdays } from './friends/Birthdays'
import { Today } from './questions/Today'

const app = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<FriendList />} />
        <Route path="/today" element={<Today />} />
        <Route path="/friends/new" element={<FriendForm />} />
        <Route path="/friends/:id" element={<FriendDetail />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(async () => {
  await localdb.clearAll()
  useData.getState().clear()
  await useData.getState().load('u1', (await createVault('test passphrase', 1000)).dek)
})

it('creates a friend with a custom field and shows them in the list', async () => {
  const user = userEvent.setup()
  app('/friends/new')
  await user.type(screen.getByLabelText('Name'), 'Alex Example')
  await user.click(screen.getByText(/Add a field/))
  await user.type(screen.getByLabelText('Field 1 label'), 'Pet')
  await user.type(screen.getByLabelText('Field 1 value'), 'Cat')
  await user.click(screen.getByText('Save friend'))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Alex Example' })).toBeInTheDocument())
  await user.click(screen.getByRole('tab', { name: 'Details' }))
  expect(screen.getByText('Pet')).toBeInTheDocument()
  expect(useData.getState().friends[0]?.customFields).toEqual([{ label: 'Pet', value: 'Cat' }])
})

it('requires a name', async () => {
  app('/friends/new')
  fireEvent.click(screen.getByText('Save friend'))
  expect(await screen.findByRole('alert')).toHaveTextContent(/enter a name/i)
})

it('searches and sorts friends', async () => {
  const mk = (name: string, birthday?: string) => ({ id: name, name, birthday, customFields: [], createdAt: 0 })
  await useData.getState().put('friend', mk('Zed'))
  await useData.getState().put('friend', mk('Amy'))
  app('/')
  const names = () => screen.getAllByRole('link').map((l) => l.textContent).filter((t) => /Zed|Amy/.test(t ?? ''))
  expect(names()[0]).toMatch(/Amy/)
  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  await userEvent.type(screen.getByLabelText('Search friends'), 'ze')
  expect(screen.queryByText(/Amy/)).not.toBeInTheDocument()
})

it('lists upcoming birthdays soonest first', () => {
  const now = new Date(2026, 5, 1)
  const mk = (id: string, birthday: string) => ({ id, name: id, birthday, customFields: [], createdAt: 0 })
  const r = upcomingBirthdays([mk('late', '--07-15'), mk('soon', '--06-03'), mk('far', '--01-01')], 60, now)
  expect(r.map((x) => x.friend.id)).toEqual(['soon', 'late'])
})

it('daily questions: answer one, skip one, and keep the list on reopen', async () => {
  const user = userEvent.setup()
  await useData.getState().put('friend', { id: 'f1', name: 'Alex Example', customFields: [], createdAt: 0 })
  const first = app('/today')
  await screen.findByText(/0 of 5 done/)
  await user.type(screen.getByLabelText('Answer'), 'Blue')
  await user.click(screen.getByText('Save answer'))
  await screen.findByText(/1 of 5 done/)
  expect(useData.getState().answers).toHaveLength(1)
  expect(useData.getState().answers[0]).toMatchObject({ friendId: 'f1', value: 'Blue', source: 'my_guess' })
  await user.click(screen.getByText('Skip'))
  await screen.findByText(/2 of 5 done/)
  const planned = useData.getState().dailyLogs[0]!.planned
  first.unmount()
  app('/today')
  await screen.findByText(/2 of 5 done/)
  expect(useData.getState().dailyLogs[0]!.planned).toEqual(planned)
  await user.click(screen.getByText("I don't know"))
  await screen.findByText(/3 of 5 done/)
  expect(useData.getState().dailyLogs[0]!.entries.map((e) => e.result)).toEqual(['answered', 'skipped', 'dont_know'])
})

it('friend page groups answers, flags old ones and deletes a friend with their data', async () => {
  const user = userEvent.setup()
  const { put } = useData.getState()
  await put('friend', { id: 'f1', name: 'Alex Example', customFields: [], createdAt: 0 })
  const old = Date.now() - 400 * 86_400_000
  await put('answer', { id: 'a1', friendId: 'f1', questionId: 'favour-01', value: 'Old answer', source: 'they_told_me', confidence: 4, recordedAt: old, lastConfirmedAt: old })
  app('/friends/f1')
  expect(screen.getByText('Old answer')).toBeInTheDocument()
  expect(screen.getByText('They told me', { exact: false })).toBeInTheDocument()
  expect(screen.getByText('may be out of date')).toBeInTheDocument()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  await user.click(screen.getByRole('tab', { name: 'Details' }))
  await user.click(screen.getByText('Delete friend'))
  await waitFor(() => expect(useData.getState().friends).toHaveLength(0))
  expect(useData.getState().answers).toHaveLength(0)
  expect(within(document.body).queryByText('Old answer')).not.toBeInTheDocument()
})

it('profile: shows guess accuracy and category coverage as two separate numbers', async () => {
  const { put } = useData.getState()
  await put('friend', { id: 'f1', name: 'Alex Example', customFields: [], createdAt: 0 })
  await put('answer', { id: 'a1', friendId: 'f1', questionId: 'favour-01', value: 'x', source: 'quiz', confidence: 5, recordedAt: 1, lastConfirmedAt: 1 })
  const mk = (n: number, outcome: 'right' | 'wrong') => ({ id: `c${n}`, friendId: 'f1', questionId: 'favour-01', quizId: 'z', quizAnswerId: 'a1', myValue: 'a', mySource: 'my_guess' as const, myConfidence: 3 as const, theirValue: 'b', outcome, auto: true, createdAt: 1 })
  app('/friends/f1')
  expect(screen.getByTestId('accuracy')).toHaveTextContent('–')
  expect(screen.getByText('Guess accuracy · 0 of 3 guesses checked')).toBeInTheDocument()
  await put('comparison', mk(1, 'right')); await put('comparison', mk(2, 'right')); await put('comparison', mk(3, 'wrong'))
  await waitFor(() => expect(screen.getByTestId('accuracy')).toHaveTextContent('67%'))
  expect(screen.getByTestId('coverage')).toHaveTextContent('1/11')
  expect(screen.getByText('How is this worked out?')).toBeInTheDocument()
})
