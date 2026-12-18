// Exercises the app's real Firestore code (src/firebase/repo.ts) and real encrypted payloads
// against firestore.rules in the emulator. Started by `npm run test:rules` (no login, demo project).
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  type Firestore, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, query, setDoc, updateDoc, where,
} from 'firebase/firestore'
import {
  createVault, decryptQuiz, decryptQuizResponse, encryptQuiz, encryptQuizResponse, encryptRecord, generateQuizKey,
} from '../src/crypto'

let active: Firestore
vi.mock('../src/firebase/app', () => ({ getDb: () => active }))
import * as repo from '../src/firebase/repo'
import * as quizRepo from '../src/firebase/quizRepo'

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

  it('everything else outside users/{uid} and quizzes is closed', async () => {
    await denied(setDoc(doc(alice, 'users/alice'), { name: 'x' }))
    await denied(getDoc(doc(alice, 'users/alice/other/x')))
    await denied(setDoc(doc(alice, 'other/x'), { a: 1 }))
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

// ── Phase 2: quizzes ────────────────────────────────────────────────────────────────────────────────────────────
describe('quizzes (CLAUDE.md §8)', () => {
  const DAY = 86_400_000
  const quiz = (over: object = {}) => ({
    ownerUid: 'alice', iv: 'A'.repeat(16), ciphertext: 'abc', createdAt: Date.now(), expiresAt: Date.now() + 14 * DAY, open: true, ...over,
  })
  const resp = (over: object = {}) => ({ iv: 'B'.repeat(16), ciphertext: 'xyz', createdAt: Date.now(), ...over })
  // The real anonymous token has sign_in_provider "anonymous"; Google users have "google.com".
  let alice2: Firestore, carol: Firestore, dave: Firestore
  beforeAll(() => {
    const mk = (uid: string, provider: 'google.com' | 'anonymous') => {
      const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, `q-${uid}-${apps.length}`)
      apps.push(app)
      const db = getFirestore(app)
      connectFirestoreEmulator(db, host!, Number(port), { mockUserToken: { user_id: uid, firebase: { sign_in_provider: provider } } })
      return db
    }
    alice2 = mk('alice', 'google.com'); carol = mk('carol', 'anonymous'); dave = mk('dave', 'anonymous')
  })
  const makeQuiz = (body = quiz()) => setDoc(doc(alice2, 'quizzes/q1'), body)
  const answer = (db: Firestore, uid: string, body: object = resp()) => setDoc(doc(db, `quizzes/q1/responses/${uid}`), body)

  it('the owner can create, read, list, close and delete a quiz', async () => {
    await makeQuiz()
    expect((await getDoc(doc(alice2, 'quizzes/q1'))).exists()).toBe(true)
    const mine = await getDocs(query(collection(alice2, 'quizzes'), where('ownerUid', '==', 'alice')))
    expect(mine.size).toBe(1)
    await updateDoc(doc(alice2, 'quizzes/q1'), { open: false })
    await deleteDoc(doc(alice2, 'quizzes/q1'))
  })

  it('anonymous users cannot create quizzes; nobody can create one for someone else', async () => {
    await denied(setDoc(doc(carol, 'quizzes/q1'), quiz({ ownerUid: 'carol' })))
    await denied(makeQuiz(quiz({ ownerUid: 'bob' })))
    await denied(setDoc(doc(anon, 'quizzes/q1'), quiz()))
  })

  it.each([
    ['a plaintext field', { title: 'Kasun quiz' }],
    ['a wrong-length IV', { iv: 'short' }],
    ['ciphertext over 900 KB', { ciphertext: 'A'.repeat(900_001) }],
    ['already closed', { open: false }],
    ['already expired', { expiresAt: Date.now() - 1000 }],
    ['an expiry over 31 days away', { expiresAt: Date.now() + 40 * DAY }],
    ['a non-number expiry', { expiresAt: 'tomorrow' }],
  ])('rejects a quiz with %s', async (_, over) => { await denied(makeQuiz(quiz(over))) })

  it('a signed-in anonymous user can read one open quiz by id, but not list quizzes', async () => {
    await makeQuiz()
    expect((await getDoc(doc(carol, 'quizzes/q1'))).data()?.ciphertext).toBe('abc')
    await denied(getDocs(collection(carol, 'quizzes')))
    await denied(getDocs(query(collection(carol, 'quizzes'), where('ownerUid', '==', 'alice'))))
    await denied(getDoc(doc(anon, 'quizzes/q1')))
  })

  it('a closed or expired quiz cannot be read by others, but the owner still can', async () => {
    await makeQuiz()
    await updateDoc(doc(alice2, 'quizzes/q1'), { open: false })
    await denied(getDoc(doc(carol, 'quizzes/q1')))
    expect((await getDoc(doc(alice2, 'quizzes/q1'))).exists()).toBe(true)
    await setDoc(doc(alice2, 'quizzes/q2'), quiz())
    await updateDoc(doc(alice2, 'quizzes/q2'), { expiresAt: Date.now() + 1500 })
    await new Promise((r) => setTimeout(r, 2200))
    // A user who has not read it before (a client that already read it may serve its own cached copy).
    await denied(getDoc(doc(dave, 'quizzes/q2')))
    expect((await getDoc(doc(alice2, 'quizzes/q2'))).exists()).toBe(true)
  })

  it('only the owner can change a quiz, and only its open flag or expiry', async () => {
    await makeQuiz()
    await denied(updateDoc(doc(carol, 'quizzes/q1'), { open: false }))
    await denied(deleteDoc(doc(carol, 'quizzes/q1')))
    await denied(updateDoc(doc(alice2, 'quizzes/q1'), { ciphertext: 'swapped' }))
    await denied(updateDoc(doc(alice2, 'quizzes/q1'), { ownerUid: 'carol' }))
    await denied(updateDoc(doc(alice2, 'quizzes/q1'), { open: 'yes' }))
    await denied(updateDoc(doc(alice2, 'quizzes/q1'), { expiresAt: Date.now() + 90 * DAY }))
    await updateDoc(doc(alice2, 'quizzes/q1'), { expiresAt: Date.now() + 20 * DAY })
  })

  it('a friend can answer once while the quiz is open (the response id must be their own uid)', async () => {
    await makeQuiz()
    await answer(carol, 'carol')
    await denied(answer(carol, 'carol', resp({ ciphertext: 'again' }))) // second write = update
    await denied(updateDoc(doc(carol, 'quizzes/q1/responses/carol'), { ciphertext: 'edit' }))
    await denied(answer(dave, 'carol')) // someone else's id
    await denied(answer(anon, 'anon'))
    await answer(dave, 'dave') // a different friend can still answer
  })

  it.each([
    ['a plaintext field', { name: 'Kasun' }],
    ['a wrong-length IV', { iv: 'nope' }],
    ['ciphertext over 900 KB', { ciphertext: 'A'.repeat(900_001) }],
  ])('rejects a response with %s', async (_, over) => {
    await makeQuiz()
    await denied(answer(carol, 'carol', { ...resp(), ...over }))
  })

  it('rejects a response with a missing field', async () => {
    await makeQuiz()
    await denied(answer(carol, 'carol', { iv: 'B'.repeat(16), ciphertext: 'x' }))
  })

  it('nobody can answer a closed or missing quiz', async () => {
    await denied(answer(carol, 'carol')) // no quiz yet
    await makeQuiz()
    await updateDoc(doc(alice2, 'quizzes/q1'), { open: false })
    await denied(answer(carol, 'carol'))
  })

  it('only the quiz owner can read or delete responses; the friend cannot read their own back', async () => {
    await makeQuiz()
    await answer(carol, 'carol')
    expect((await getDocs(collection(alice2, 'quizzes/q1/responses'))).size).toBe(1)
    await denied(getDocs(collection(carol, 'quizzes/q1/responses')))
    await denied(getDoc(doc(carol, 'quizzes/q1/responses/carol')))
    await denied(getDocs(collection(dave, 'quizzes/q1/responses')))
    await denied(deleteDoc(doc(carol, 'quizzes/q1/responses/carol')))
    await deleteDoc(doc(alice2, 'quizzes/q1/responses/carol'))
  })

  it("another real user cannot read or delete someone else's responses or quiz", async () => {
    await makeQuiz()
    await answer(carol, 'carol')
    await denied(getDocs(collection(bob, 'quizzes/q1/responses')))
    await denied(deleteDoc(doc(bob, 'quizzes/q1')))
    await denied(getDoc(doc(bob, 'quizzes/q1/responses/carol')))
  })
})

describe('the app\'s real quiz code paths (src/firebase/quizRepo.ts) against the rules', () => {
  let owner: Firestore, friend: Firestore, other: Firestore
  beforeAll(() => {
    const mk = (uid: string, provider: 'google.com' | 'anonymous') => {
      const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, `r-${uid}-${apps.length}`)
      apps.push(app)
      const db = getFirestore(app)
      connectFirestoreEmulator(db, host!, Number(port), { mockUserToken: { user_id: uid, firebase: { sign_in_provider: provider } } })
      return db
    }
    owner = mk('owner1', 'google.com'); friend = mk('friend1', 'anonymous'); other = mk('friend2', 'anonymous')
  })

  it('create → friend opens and decrypts → friend answers → owner imports → close → delete', async () => {
    const { key } = await generateQuizKey()
    const content = { v: 1 as const, askerName: 'Sam', questions: [{ id: 'q1', text: 'Favourite film?', answerType: 'short_text' as const }] }
    const sealed = await encryptQuiz(key, 'quiz-a', content)
    await quizRepo.createQuiz(owner, 'quiz-a', { ...sealed, ownerUid: 'owner1', createdAt: Date.now(), expiresAt: Date.now() + 14 * 86_400_000, open: true })

    const seen = await quizRepo.getQuiz(friend, 'quiz-a')
    expect(await decryptQuiz(key, 'quiz-a', seen!)).toEqual(content)

    const reply = await encryptQuizResponse(key, 'quiz-a', 'friend1', { v: 1, answers: [{ questionId: 'q1', value: 'Spirited Away' }] })
    await quizRepo.submitResponse(friend, 'quiz-a', 'friend1', reply)
    await denied(quizRepo.submitResponse(friend, 'quiz-a', 'friend1', reply)) // write-once
    await denied(quizRepo.listResponses(friend, 'quiz-a'))

    const [got] = await quizRepo.listResponses(owner, 'quiz-a')
    expect(got!.id).toBe('friend1')
    expect((await decryptQuizResponse(key, 'quiz-a', got!.id, got!)).answers[0]!.value).toBe('Spirited Away')

    await quizRepo.closeQuiz(owner, 'quiz-a')
    expect(await quizRepo.getQuiz(other, 'quiz-a')).toBeNull() // closed looks like "not available"
    await denied(quizRepo.submitResponse(other, 'quiz-a', 'friend2', reply))

    await quizRepo.deleteQuiz(owner, 'quiz-a')
    expect(await quizRepo.getQuiz(owner, 'quiz-a')).toBeNull()
    // Responses can't be listed once the parent is gone, so bring the quiz back and check they are really deleted.
    await quizRepo.createQuiz(owner, 'quiz-a', { ...sealed, ownerUid: 'owner1', createdAt: Date.now(), expiresAt: Date.now() + 86_400_000, open: true })
    expect(await quizRepo.listResponses(owner, 'quiz-a')).toEqual([])
  })

  it('a missing quiz is just null for the friend', async () => {
    expect(await quizRepo.getQuiz(friend, 'nope')).toBeNull()
  })

  it('"delete everything" also removes my quizzes and their responses', async () => {
    const { key } = await generateQuizKey()
    for (const id of ['quiz-b', 'quiz-c']) {
      const sealed = await encryptQuiz(key, id, { v: 1, askerName: 'Sam', questions: [] })
      await quizRepo.createQuiz(owner, id, { ...sealed, ownerUid: 'owner1', createdAt: Date.now(), expiresAt: Date.now() + 86_400_000, open: true })
    }
    await quizRepo.submitResponse(friend, 'quiz-b', 'friend1', await encryptQuizResponse(key, 'quiz-b', 'friend1', { v: 1, answers: [] }))
    await as(owner, () => repo.deleteEverything('owner1'))
    expect((await getDocs(query(collection(owner, 'quizzes'), where('ownerUid', '==', 'owner1')))).size).toBe(0)
    const again = await encryptQuiz(key, 'quiz-b', { v: 1, askerName: 'Sam', questions: [] })
    await quizRepo.createQuiz(owner, 'quiz-b', { ...again, ownerUid: 'owner1', createdAt: Date.now(), expiresAt: Date.now() + 86_400_000, open: true })
    expect(await quizRepo.listResponses(owner, 'quiz-b')).toEqual([]) // the friend's response went with it
  })
})
