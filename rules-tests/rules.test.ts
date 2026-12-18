// Exercises the app's real Firestore code (src/firebase/repo.ts) and real encrypted payloads
// against firestore.rules in the emulator. Started by `npm run test:rules` (no login, demo project).
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { type Firestore, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, setDoc } from 'firebase/firestore'
import { createVault, encryptRecord } from '../src/crypto'

let active: Firestore
vi.mock('../src/firebase/app', () => ({ getDb: () => active }))
import * as repo from '../src/firebase/repo'

const PROJECT = 'demo-knowthem'
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')
const apps: FirebaseApp[] = []

function dbAs(uid: string | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, `app-${uid}-${apps.length}`)
  apps.push(app)
  const db = getFirestore(app)
  connectFirestoreEmulator(db, host!, Number(port), uid ? { mockUserToken: { user_id: uid } } : undefined)
  return db
}

let alice: Firestore, bob: Firestore, anon: Firestore
beforeAll(() => {
  alice = dbAs('alice'); bob = dbAs('bob'); anon = dbAs(null)
})
beforeEach(async () => {
  await fetch(`http://${host}:${port}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
})
afterAll(async () => { await Promise.all(apps.map((a) => deleteApp(a))) })

const as = <T,>(db: Firestore, fn: () => Promise<T>) => { active = db; return fn() }
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' })

describe('app code paths are allowed for the owner', () => {
  it('first sign-in: reading a vault that does not exist yet', async () => {
    expect(await as(alice, () => repo.getVaultMeta('alice'))).toBeNull()
  })

  it('setup, unlock read, passphrase reset, records CRUD, delete everything', async () => {
    const v = await createVault('a long test passphrase') // real 600k-iteration meta
    await as(alice, () => repo.setVaultMeta('alice', v.meta))
    expect(await as(alice, () => repo.getVaultMeta('alice'))).toEqual(v.meta)
    await as(alice, () => repo.setVaultMeta('alice', { ...v.meta, salt: v.meta.salt.split('').reverse().join('') })) // update

    // Biggest realistic record: friend with a full 150 KB photo.
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil((150 * 1024 * 4) / 3))
    const friend = await encryptRecord(v.dek, 'friend', { id: crypto.randomUUID(), name: 'Fake', photo, customFields: [], createdAt: 1 })
    const others = await Promise.all((['memory', 'answer', 'settings', 'dailyLog'] as const).map((t) =>
      encryptRecord(v.dek, t, { id: t === 'settings' ? 'settings' : crypto.randomUUID() })))
    for (const r of [friend, ...others]) await as(alice, () => repo.putRecord('alice', r))
    await as(alice, () => repo.putRecord('alice', { ...friend, updatedAt: Date.now() })) // update

    const listed = await as(alice, () => repo.listRecords('alice'))
    expect(listed.map((r) => r.id).sort()).toEqual([friend, ...others].map((r) => r.id).sort())
    await as(alice, () => repo.deleteRecord('alice', others[0]!.id))
    await as(alice, () => repo.deleteEverything('alice'))
    expect(await as(alice, () => repo.listRecords('alice'))).toEqual([])
    expect(await as(alice, () => repo.getVaultMeta('alice'))).toBeNull()
  })
})

describe('everyone else is denied', () => {
  it('other users and signed-out clients cannot read or write my data', async () => {
    const v = await createVault('a long test passphrase')
    const rec = await encryptRecord(v.dek, 'friend', { id: 'r1' })
    await as(alice, () => repo.setVaultMeta('alice', v.meta))
    await as(alice, () => repo.putRecord('alice', rec))
    for (const db of [bob, anon]) {
      await denied(as(db, () => repo.getVaultMeta('alice')))
      await denied(as(db, () => repo.listRecords('alice')))
      await denied(as(db, () => repo.putRecord('alice', rec)))
      await denied(as(db, () => repo.setVaultMeta('alice', v.meta)))
      await denied(deleteDoc(doc(db, 'users/alice/records/r1')))
    }
  })

  it('everything outside users/{uid} is closed (quizzes come in Phase 2)', async () => {
    await denied(getDocs(collection(alice, 'quizzes')))
    await denied(setDoc(doc(alice, 'quizzes/q1'), { ownerUid: 'alice' }))
    await denied(setDoc(doc(alice, 'users/alice'), { name: 'x' }))
    await denied(getDoc(doc(alice, 'users/alice/other/x')))
  })
})

describe('shape checks reject anything that is not ciphertext', () => {
  const good = { type: 'friend', iv: 'A'.repeat(16), ciphertext: 'abc', updatedAt: 1, version: 1 }
  const put = (body: object) => setDoc(doc(alice, 'users/alice/records/r1'), body)

  it('accepts the exact record shape', async () => { await put(good) })
  it.each([
    ['a plaintext field', { ...good, name: 'Plaintext Name' }],
    ['a missing field', { type: 'friend', iv: good.iv, ciphertext: 'abc', updatedAt: 1 }],
    ['a wrong-length IV', { ...good, iv: 'short' }],
    ['ciphertext over 900 KB', { ...good, ciphertext: 'A'.repeat(900_001) }],
    ['a non-integer version', { ...good, version: 1.5 }],
    ['a long type', { ...good, type: 'x'.repeat(40) }],
  ])('rejects a record with %s', async (_, body) => { await denied(put(body)) })

  it('rejects vault meta with extra fields or low iterations', async () => {
    const { meta } = await createVault('a long test passphrase')
    await denied(setDoc(doc(alice, 'users/alice/vault/meta'), { ...meta, passphrase: 'leak' }))
    await denied(setDoc(doc(alice, 'users/alice/vault/meta'), { ...meta, iterations: 1000 }))
    await denied(setDoc(doc(alice, 'users/alice/vault/meta'), { ...meta, wrappedDekPass: { ...meta.wrappedDekPass, x: 1 } }))
  })
})
