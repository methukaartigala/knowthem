import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { createVault } from '../../crypto'
import { localdb } from '../../store/localdb'

vi.mock('../../firebase/repo', () => ({ putRecord: vi.fn(), deleteRecord: vi.fn(), listRecords: vi.fn(async () => []) }))
vi.mock('../../firebase/app', () => ({ getDb: () => ({}) }))

import { useData } from '../../store/data'
import { Ranking } from './Ranking'

const cmp = (friendId: string, n: number, outcome: 'right' | 'partly' | 'wrong') => ({
  id: `${friendId}${n}`, friendId, questionId: 'favour-01', quizId: 'z', quizAnswerId: 'a', myValue: 'a', mySource: 'my_guess' as const,
  myConfidence: 3 as const, theirValue: 'b', outcome, auto: true, createdAt: 1,
})

beforeEach(async () => {
  await localdb.clearAll()
  useData.getState().clear()
  await useData.getState().load('u1', (await createVault('test passphrase', 1000)).dek)
})

it('ranks by guess accuracy, explains the numbers, and lists friends without enough checked guesses separately', async () => {
  const { put } = useData.getState()
  for (const [id, name] of [['a', 'Asha'], ['b', 'Bo'], ['c', 'Cy']]) await put('friend', { id: id!, name: name!, customFields: [], createdAt: 0 })
  for (let n = 0; n < 3; n++) { await put('comparison', cmp('a', n, 'partly')); await put('comparison', cmp('b', n, 'right')) }
  await put('comparison', cmp('c', 0, 'right'))
  render(<MemoryRouter initialEntries={['/ranking']}><Routes><Route path="/ranking" element={<Ranking />} /></Routes></MemoryRouter>)

  expect(screen.getByText('Guess accuracy')).toBeInTheDocument() // the explanation is always visible here
  expect(screen.getByText(/the points earned divided by the weight/)).toBeInTheDocument()
  const ranked = within(screen.getByRole('region', { name: 'Ranked' })).getAllByRole('listitem')
  expect(ranked.map((li) => li.textContent)).toEqual([
    expect.stringContaining('Bo'), expect.stringContaining('Asha'),
  ])
  expect(ranked[0]).toHaveTextContent('100%')
  expect(ranked[0]).toHaveTextContent('3 checked: 3 right · 0 partly · 0 wrong')
  expect(ranked[1]).toHaveTextContent('50%')
  const rest = screen.getByRole('region', { name: 'Not ranked yet' })
  expect(rest).toHaveTextContent('Cy')
  expect(rest).toHaveTextContent('1 of 3 guesses checked')
})
