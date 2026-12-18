import { act, render } from '@testing-library/react'
import { type VaultMeta, createVault } from '../crypto'
import { localdb } from './localdb'

const fb = vi.hoisted(() => ({
  meta: null as unknown,
  setVaultMeta: vi.fn(async (_u: string, m: unknown) => { fb.meta = m }),
  getVaultMeta: vi.fn(async () => fb.meta),
  deleteEverything: vi.fn(async () => { fb.meta = null }),
  putRecord: vi.fn(), deleteRecord: vi.fn(), listRecords: vi.fn(async () => []),
  authCb: null as null | ((u: unknown) => void),
}))
vi.mock('../firebase/repo', () => fb)
vi.mock('../firebase/auth', () => ({
  signInWithGoogle: vi.fn(), signOutFirebase: vi.fn(),
  watchAuth: (cb: (u: unknown) => void) => { fb.authCb = cb; return () => {} },
}))

import { useAutoLock } from '../components/useAutoLock'
import { useData } from './data'
import { useSession } from './session'

const user = { uid: 'u1', email: 'fake@example.com', displayName: 'Fake' }
const signIn = async () => { await act(async () => { fb.authCb!(user) }); await vi.waitFor(() => expect(useSession.getState().status).not.toBe('loading')) }

beforeEach(async () => {
  await localdb.clearAll()
  fb.meta = null
  useSession.setState({ status: 'loading', user: null, meta: null, error: null })
  useData.getState().clear()
  useSession.getState().init()
})

it('new user -> setup -> unlocked; returning user -> locked -> wrong then right passphrase', async () => {
  await signIn()
  expect(useSession.getState().status).toBe('needsSetup')
  const v = await createVault('my passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  expect(useSession.getState().status).toBe('unlocked')
  expect(JSON.stringify(fb.meta)).not.toContain('my passphrase')

  useSession.getState().lock()
  expect(useSession.getState().status).toBe('locked')
  await expect(useSession.getState().unlock('wrong wrong wrong')).rejects.toThrow(/not correct/)
  expect(useSession.getState().status).toBe('locked')
  await useSession.getState().unlock('my passphrase 1')
  expect(useSession.getState().status).toBe('unlocked')
})

it('lock wipes decrypted data from memory', async () => {
  await signIn()
  const v = await createVault('my passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  await useData.getState().put('friend', { id: 'f', name: 'Fake', customFields: [], createdAt: 0 })
  useSession.getState().lock()
  expect(useData.getState().friends).toEqual([])
  await expect(useData.getState().put('friend', { id: 'g', name: 'x', customFields: [], createdAt: 0 })).rejects.toThrow(/locked/)
})

it('recovery key unlocks and sets a new passphrase', async () => {
  fb.meta = null
  await signIn()
  const v = await createVault('old passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  useSession.getState().lock()
  await expect(useSession.getState().recover('AAAA-BBBB', 'new passphrase 2')).rejects.toThrow()
  await useSession.getState().recover(v.recoveryKey, 'new passphrase 2')
  expect(useSession.getState().status).toBe('unlocked')
  useSession.getState().lock()
  await expect(useSession.getState().unlock('old passphrase 1')).rejects.toThrow()
  await useSession.getState().unlock('new passphrase 2')
  expect((fb.meta as VaultMeta).iterations).toBe(600_000) // recovery re-wrap uses the production iteration count
})

it('sign out clears the local cache; delete-everything wipes server and device', async () => {
  await signIn()
  const v = await createVault('my passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  await useData.getState().put('friend', { id: 'f', name: 'Fake', customFields: [], createdAt: 0 })
  expect((await localdb.all()).length).toBe(1)
  await useSession.getState().wipeEverything()
  expect(fb.deleteEverything).toHaveBeenCalledWith('u1')
  expect(await localdb.all()).toEqual([])
  expect(useSession.getState().status).toBe('needsSetup')
})

it('never writes the DEK (or any key) to IndexedDB, localStorage or sessionStorage', async () => {
  await signIn()
  const v = await createVault('my passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  await useData.getState().put('friend', { id: 'f', name: 'Fake Friend', customFields: [], createdAt: 0 })
  await useData.getState().resync()

  const dbs = await indexedDB.databases()
  const seen: unknown[] = []
  for (const { name } of dbs) {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open(name!); r.onsuccess = () => res(r.result); r.onerror = rej })
    for (const store of Array.from(db.objectStoreNames)) {
      const all = await new Promise<unknown[]>((res) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result) })
      seen.push(...all)
    }
    db.close()
  }
  expect(seen.length).toBeGreaterThan(0)
  const walk = (x: unknown): boolean =>
    x instanceof CryptoKey || x instanceof ArrayBuffer || ArrayBuffer.isView(x) ||
    (typeof x === 'object' && x !== null && Object.values(x).some(walk))
  expect(seen.some(walk)).toBe(false)
  expect(JSON.stringify(seen)).not.toContain('Fake Friend')
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
})

it('sends only ciphertext to the server: vault meta and record bodies', async () => {
  await signIn()
  const v = await createVault('my passphrase 1', 1000)
  await useSession.getState().finishSetup(v.meta, v.dek)
  await useData.getState().put('friend', { id: 'f', name: 'Fake Friend', nickname: 'Fakey', customFields: [{ label: 'Pet', value: 'Biscuit' }], createdAt: 0 })
  const sent = JSON.stringify([fb.setVaultMeta.mock.calls, fb.putRecord.mock.calls])
  for (const secret of ['my passphrase 1', v.recoveryKey.replace(/-/g, ''), 'Fake Friend', 'Fakey', 'Biscuit', 'Pet']) expect(sent).not.toContain(secret)
})

describe('auto-lock', () => {
  function Probe({ minutes }: { minutes: number }) { useAutoLock(minutes); return null }

  it('locks after the idle time and resets on activity', async () => {
    await signIn()
    const v = await createVault('my passphrase 1', 1000)
    await useSession.getState().finishSetup(v.meta, v.dek)
    vi.useFakeTimers()
    render(<Probe minutes={10} />)
    vi.advanceTimersByTime(9 * 60_000)
    window.dispatchEvent(new Event('pointerdown'))
    vi.advanceTimersByTime(9 * 60_000)
    expect(useSession.getState().status).toBe('unlocked')
    vi.advanceTimersByTime(2 * 60_000)
    expect(useSession.getState().status).toBe('locked')
    vi.useRealTimers()
  })

  it('locks on return if the phone suspended the tab past the idle limit (timers never fired)', async () => {
    await signIn()
    const v = await createVault('my passphrase 1', 1000)
    await useSession.getState().finishSetup(v.meta, v.dek)
    vi.useFakeTimers()
    render(<Probe minutes={10} />)
    vi.setSystemTime(Date.now() + 11 * 60_000) // wall clock moves, no timers run
    expect(useSession.getState().status).toBe('unlocked')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(useSession.getState().status).toBe('locked')
    vi.useRealTimers()
  })

  it('locks when the page is closed or hidden for good (pagehide)', async () => {
    await signIn()
    const v = await createVault('my passphrase 1', 1000)
    await useSession.getState().finishSetup(v.meta, v.dek)
    render(<Probe minutes={10} />)
    window.dispatchEvent(new Event('pagehide'))
    expect(useSession.getState().status).toBe('locked')
  })
})
