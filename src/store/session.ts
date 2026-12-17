import { create } from 'zustand'
import {
  type VaultMeta,
  rewrapWithNewPassphrase,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
} from '../crypto'
import { type AuthUser, signInWithGoogle, signOutFirebase, watchAuth } from '../firebase/auth'
import * as repo from '../firebase/repo'
import { useData } from './data'
import { cachedVaultMeta, localdb } from './localdb'

export type Status = 'loading' | 'signedOut' | 'needsSetup' | 'locked' | 'unlocked' | 'error'

interface SessionState {
  status: Status
  user: AuthUser | null
  meta: VaultMeta | null
  error: string | null
  init(): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
  /** Create the vault. Call only after the user confirmed they saved the recovery key. */
  finishSetup(meta: VaultMeta, dek: CryptoKey): Promise<void>
  unlock(passphrase: string): Promise<void>
  recover(recoveryKey: string, newPassphrase: string): Promise<void>
  lock(): void
  wipeEverything(): Promise<void>
}

let dek: CryptoKey | null = null // the DEK lives only here, in memory

async function fetchMeta(uid: string): Promise<VaultMeta | null> {
  try {
    const meta = await repo.getVaultMeta(uid)
    if (meta) await cachedVaultMeta.set(uid, meta)
    return meta
  } catch (e) {
    // Offline: fall back to the cached copy (it is only wrapped keys, no plaintext).
    const cached = await cachedVaultMeta.get()
    if (cached?.uid === uid) return cached.meta
    throw e
  }
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  user: null,
  meta: null,
  error: null,

  init() {
    return watchAuth(async (user) => {
      if (!user) {
        dek = null
        useData.getState().clear()
        set({ status: 'signedOut', user: null, meta: null, error: null })
        return
      }
      if (get().user?.uid === user.uid && get().status !== 'loading') return
      set({ user, status: 'loading', error: null })
      try {
        const cached = await cachedVaultMeta.get()
        if (cached && cached.uid !== user.uid) await localdb.clearAll() // different account on this device
        const meta = await fetchMeta(user.uid)
        set({ meta, status: meta ? 'locked' : 'needsSetup' })
      } catch (e) {
        set({ status: 'error', error: e instanceof Error ? e.message : 'Could not reach Firebase' })
      }
    })
  },

  signIn: async () => {
    set({ error: null })
    try {
      await signInWithGoogle()
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Sign-in failed' })
    }
  },

  async signOut() {
    dek = null
    useData.getState().clear()
    await localdb.clearAll()
    await signOutFirebase()
  },

  async finishSetup(meta, newDek) {
    const uid = get().user!.uid
    await repo.setVaultMeta(uid, meta)
    await cachedVaultMeta.set(uid, meta)
    dek = newDek
    set({ meta })
    await useData.getState().load(uid, newDek)
    set({ status: 'unlocked' })
  },

  async unlock(passphrase) {
    const { meta, user } = get()
    if (!meta || !user) return
    dek = await unlockWithPassphrase(meta, passphrase) // throws WrongPassphraseError
    await useData.getState().load(user.uid, dek)
    set({ status: 'unlocked' })
  },

  async recover(recoveryKey, newPassphrase) {
    const { meta, user } = get()
    if (!meta || !user) return
    await unlockWithRecoveryKey(meta, recoveryKey) // validates the key first
    const next = await rewrapWithNewPassphrase(meta, recoveryKey, newPassphrase)
    await repo.setVaultMeta(user.uid, next.meta)
    await cachedVaultMeta.set(user.uid, next.meta)
    dek = next.dek
    set({ meta: next.meta })
    await useData.getState().load(user.uid, dek)
    set({ status: 'unlocked' })
  },

  lock() {
    if (get().status !== 'unlocked') return
    dek = null
    useData.getState().clear()
    set({ status: 'locked' })
  },

  async wipeEverything() {
    const uid = get().user?.uid
    if (!uid) return
    await repo.deleteEverything(uid)
    dek = null
    useData.getState().clear()
    await localdb.clearAll()
    set({ meta: null, status: 'needsSetup' })
  },
}))

