const fs = vi.hoisted(() => ({
  setDoc: vi.fn(async () => {}),
  doc: vi.fn((...p: unknown[]) => ({ path: p.filter((x) => typeof x === 'string').join('/') })),
  collection: vi.fn((...p: unknown[]) => p.filter((x) => typeof x === 'string').join('/')),
  getDoc: vi.fn(), getDocs: vi.fn(), deleteDoc: vi.fn(), writeBatch: vi.fn(),
}))
vi.mock('firebase/firestore', () => fs)
vi.mock('./app', () => ({ getDb: () => ({}) }))

import type { EncryptedRecord, VaultMeta } from '../crypto'
import { putRecord, setVaultMeta } from './repo'

beforeEach(() => vi.clearAllMocks())

it('writes exactly the five ciphertext fields of a record, dropping anything extra', async () => {
  const rec = { id: 'r1', type: 'friend', iv: 'iv', ciphertext: 'ct', updatedAt: 1, version: 1, name: 'Plaintext Name' } as EncryptedRecord
  await putRecord('u1', rec)
  const [, body] = fs.setDoc.mock.calls[0] as unknown as [unknown, Record<string, unknown>]
  expect(Object.keys(body).sort()).toEqual(['ciphertext', 'iv', 'type', 'updatedAt', 'version'])
  expect(JSON.stringify(body)).not.toContain('Plaintext Name')
})

it('writes exactly the vault meta fields, dropping anything extra', async () => {
  const meta = {
    version: 1, salt: 's', iterations: 600000, passphrase: 'leak',
    wrappedDekPass: { iv: 'a', ciphertext: 'b', extra: 'leak' }, wrappedDekRecovery: { iv: 'c', ciphertext: 'd' },
  } as unknown as VaultMeta
  await setVaultMeta('u1', meta)
  const [, body] = fs.setDoc.mock.calls[0] as unknown as [unknown, Record<string, unknown>]
  expect(Object.keys(body).sort()).toEqual(['iterations', 'salt', 'version', 'wrappedDekPass', 'wrappedDekRecovery'])
  expect(JSON.stringify(body)).not.toContain('leak')
})
