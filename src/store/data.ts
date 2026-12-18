// Decrypted, in-memory app data. Exists only while the vault is unlocked; cleared on lock.
import { create } from 'zustand'
import { type EncryptedRecord, decryptRecord, encryptRecord } from '../crypto'
import { getDb } from '../firebase/app'
import * as quizRepo from '../firebase/quizRepo'
import * as repo from '../firebase/repo'
import {
  type Answer, type Comparison, type DailyLog, DEFAULT_SETTINGS, type Friend, type Memory, type Quiz, type RecordType, type Settings,
} from '../types'
import { localdb } from './localdb'

type Payload = Friend | Memory | Answer | Settings | DailyLog | Quiz | Comparison

interface DataState {
  ready: boolean
  friends: Friend[]
  memories: Memory[]
  answers: Answer[]
  dailyLogs: DailyLog[]
  quizzes: Quiz[]
  comparisons: Comparison[]
  settings: Settings
  undecryptable: number
  syncError: string | null
  load(uid: string, dek: CryptoKey): Promise<void>
  clear(): void
  put(type: RecordType, item: Payload): Promise<void>
  remove(type: RecordType, id: string): Promise<void>
  removeFriend(id: string): Promise<void>
  resync(): Promise<void>
  /** Replace every decrypted collection from raw encrypted records (used by load and import). */
  _apply(items: { type: string; value: unknown }[]): void
}

const empty = {
  ready: false,
  friends: [] as Friend[],
  memories: [] as Memory[],
  answers: [] as Answer[],
  dailyLogs: [] as DailyLog[],
  quizzes: [] as Quiz[],
  comparisons: [] as Comparison[],
  settings: DEFAULT_SETTINGS,
  undecryptable: 0,
  syncError: null as string | null,
}

let session: { uid: string; dek: CryptoKey } | null = null

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]

async function decryptAll(dek: CryptoKey, recs: EncryptedRecord[]) {
  const items: { type: string; value: unknown }[] = []
  let bad = 0
  for (const r of recs) {
    try {
      items.push({ type: r.type, value: await decryptRecord(dek, r) })
    } catch {
      bad++ // never log record contents; just count
    }
  }
  return { items, bad }
}

async function flushAndPull(uid: string): Promise<string | null> {
  try {
    for (const e of await localdb.outbox()) {
      if (e.op === 'put' && e.record) await repo.putRecord(uid, e.record)
      else await repo.deleteRecord(uid, e.id)
      await localdb.removeOutbox(e.id)
    }
    await localdb.replaceAll(await repo.listRecords(uid))
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Sync failed'
  }
}

export const useData = create<DataState>((set, get) => ({
  ...empty,

  _apply(items) {
    const by = <T,>(t: string) => items.filter((i) => i.type === t).map((i) => i.value as T)
    set({
      friends: by<Friend>('friend'),
      memories: by<Memory>('memory'),
      answers: by<Answer>('answer'),
      dailyLogs: by<DailyLog>('dailyLog'),
      quizzes: by<Quiz>('quiz'),
      comparisons: by<Comparison>('comparison'),
      settings: { ...DEFAULT_SETTINGS, ...(by<Settings>('settings')[0] ?? {}) },
    })
  },

  async load(uid, dek) {
    session = { uid, dek }
    // 1. Show whatever is cached on this device straight away (works offline).
    let { items, bad } = await decryptAll(dek, await localdb.all())
    get()._apply(items)
    set({ ready: true, undecryptable: bad })
    // 2. Then sync with Firestore in the background.
    await get().resync()
    ;({ items, bad } = await decryptAll(dek, await localdb.all()))
    // Re-apply the cache, but keep local edits made while syncing (they are in the cache too).
    if (session?.uid === uid) {
      get()._apply(items)
      set({ undecryptable: bad })
    }
  },

  async resync() {
    if (!session) return
    const err = await flushAndPull(session.uid)
    set({ syncError: err })
  },

  clear() {
    session = null
    set({ ...empty })
  },

  async put(type, item) {
    if (!session) throw new Error('Vault is locked')
    const { uid, dek } = session
    const rec = await encryptRecord(dek, type, item)
    await localdb.put(rec)
    set((s) => {
      switch (type) {
        case 'friend': return { friends: upsert(s.friends, item as Friend) }
        case 'memory': return { memories: upsert(s.memories, item as Memory) }
        case 'answer': return { answers: upsert(s.answers, item as Answer) }
        case 'dailyLog': return { dailyLogs: upsert(s.dailyLogs, item as DailyLog) }
        case 'quiz': return { quizzes: upsert(s.quizzes, item as Quiz) }
        case 'comparison': return { comparisons: upsert(s.comparisons, item as Comparison) }
        case 'settings': return { settings: item as Settings }
      }
    })
    try {
      await repo.putRecord(uid, rec)
      set({ syncError: null })
    } catch (e) {
      await localdb.addOutbox({ id: rec.id, op: 'put', record: rec })
      set({ syncError: e instanceof Error ? e.message : 'Sync failed' })
    }
  },

  async remove(type, id) {
    if (!session) throw new Error('Vault is locked')
    const { uid } = session
    await localdb.del(id)
    set((s) => ({
      friends: type === 'friend' ? s.friends.filter((x) => x.id !== id) : s.friends,
      memories: type === 'memory' ? s.memories.filter((x) => x.id !== id) : s.memories,
      answers: type === 'answer' ? s.answers.filter((x) => x.id !== id) : s.answers,
      dailyLogs: type === 'dailyLog' ? s.dailyLogs.filter((x) => x.id !== id) : s.dailyLogs,
      quizzes: type === 'quiz' ? s.quizzes.filter((x) => x.id !== id) : s.quizzes,
      comparisons: type === 'comparison' ? s.comparisons.filter((x) => x.id !== id) : s.comparisons,
    }))
    try {
      await repo.deleteRecord(uid, id)
    } catch (e) {
      await localdb.addOutbox({ id, op: 'delete' })
      set({ syncError: e instanceof Error ? e.message : 'Sync failed' })
    }
  },

  async removeFriend(id) {
    const { memories, answers, quizzes, comparisons, remove } = get()
    for (const c of comparisons.filter((c) => c.friendId === id)) await remove('comparison', c.id)
    for (const q of quizzes.filter((q) => q.friendId === id)) {
      // Take the quiz and the friend's answers off the server too. Offline, it just can't be opened any more (the key goes with the record).
      try { await quizRepo.deleteQuiz(getDb(), q.id) } catch { /* best effort */ }
      await remove('quiz', q.id)
    }
    for (const m of memories.filter((m) => m.friendId === id)) await remove('memory', m.id)
    for (const a of answers.filter((a) => a.friendId === id)) await remove('answer', a.id)
    await remove('friend', id)
  },
}))

/** Used by import: re-encrypt arbitrary decrypted items with the current key. */
export async function importItems(items: { type: RecordType; value: Payload }[]) {
  for (const i of items) await useData.getState().put(i.type, i.value)
}
