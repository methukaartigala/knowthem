import { createVault } from '../crypto'
import { localdb } from './localdb'
import type { Friend } from '../types'

const repo = vi.hoisted(() => ({
  putRecord: vi.fn(), deleteRecord: vi.fn(), listRecords: vi.fn(async () => []),
}))
vi.mock('../firebase/repo', () => repo)

import { useData } from './data'

const friend: Friend = { id: 'f1', name: 'Fake Friend', customFields: [], createdAt: 1 }

beforeEach(async () => {
  await localdb.clearAll()
  useData.getState().clear()
  vi.clearAllMocks()
  repo.listRecords.mockImplementation(async () => [])
})

describe('data store', () => {
  it('only ever sends ciphertext to the server', async () => {
    const { dek } = await createVault('test passphrase', 1000)
    repo.listRecords.mockImplementation(async () => await localdb.all() as never)
    await useData.getState().load('u1', dek)
    await useData.getState().put('friend', friend)
    const [, sent] = repo.putRecord.mock.calls[0]!
    expect(JSON.stringify(sent)).not.toContain('Fake Friend')
    expect(sent.type).toBe('friend')
    const cached = JSON.stringify(await localdb.all())
    expect(cached).not.toContain('Fake Friend')
  })

  it('reloads decrypted data from the local cache with the same key', async () => {
    const { dek } = await createVault('test passphrase', 1000)
    repo.listRecords.mockImplementation(async () => await localdb.all() as never)
    await useData.getState().load('u1', dek)
    await useData.getState().put('friend', friend)
    useData.getState().clear()
    expect(useData.getState().friends).toEqual([])
    await useData.getState().load('u1', dek)
    expect(useData.getState().friends).toEqual([friend])
  })

  it('queues changes in the outbox when offline and flushes later', async () => {
    const { dek } = await createVault('test passphrase', 1000)
    await useData.getState().load('u1', dek)
    repo.putRecord.mockRejectedValueOnce(new Error('offline'))
    await useData.getState().put('friend', friend)
    expect(await localdb.outbox()).toHaveLength(1)
    expect(useData.getState().syncError).toBe('offline')
    repo.listRecords.mockImplementation(async () => await localdb.all() as never)
    await useData.getState().resync()
    expect(await localdb.outbox()).toHaveLength(0)
    expect(useData.getState().syncError).toBeNull()
  })

  it('counts and skips records it cannot decrypt', async () => {
    const a = await createVault('test passphrase', 1000)
    const b = await createVault('other passphrase', 1000)
    await useData.getState().load('u1', a.dek)
    await useData.getState().put('friend', friend)
    useData.getState().clear()
    repo.listRecords.mockImplementation(async () => await localdb.all() as never)
    await useData.getState().load('u1', b.dek)
    expect(useData.getState().friends).toEqual([])
    expect(useData.getState().undecryptable).toBe(1)
  })

  it('deleting a friend removes their memories and answers', async () => {
    const { dek } = await createVault('test passphrase', 1000)
    await useData.getState().load('u1', dek)
    await useData.getState().put('friend', friend)
    await useData.getState().put('memory', { id: 'm1', friendId: 'f1', date: '2024-01-01', title: 't', note: '', tags: [] })
    await useData.getState().put('answer', { id: 'a1', friendId: 'f1', questionId: 'q', value: 'v', source: 'i_observed', confidence: 3, recordedAt: 1, lastConfirmedAt: 1 })
    await useData.getState().removeFriend('f1')
    const s = useData.getState()
    expect([s.friends.length, s.memories.length, s.answers.length]).toEqual([0, 0, 0])
    expect(repo.deleteRecord).toHaveBeenCalledTimes(3)
  })
})
