// Local cache of ENCRYPTED records (plus an outbox of unsynced changes). Never holds plaintext or the DEK.
import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import type { EncryptedRecord, VaultMeta } from '../crypto'

export interface OutboxEntry {
  id: string
  op: 'put' | 'delete'
  record?: EncryptedRecord
}

interface Schema extends DBSchema {
  records: { key: string; value: EncryptedRecord }
  outbox: { key: string; value: OutboxEntry }
  meta: { key: string; value: { key: string; value: unknown } }
}

let dbp: Promise<IDBPDatabase<Schema>> | undefined
// DB name kept from when the app was called Circle: renaming it would orphan unsynced local changes.
const db = () =>
  (dbp ??= openDB<Schema>('circle-cache', 1, {
    upgrade(d) {
      d.createObjectStore('records', { keyPath: 'id' })
      d.createObjectStore('outbox', { keyPath: 'id' })
      d.createObjectStore('meta', { keyPath: 'key' })
    },
  }))

export const localdb = {
  async all() {
    return (await db()).getAll('records')
  },
  async put(rec: EncryptedRecord) {
    await (await db()).put('records', rec)
  },
  async del(id: string) {
    await (await db()).delete('records', id)
  },
  async replaceAll(recs: EncryptedRecord[]) {
    const tx = (await db()).transaction('records', 'readwrite')
    await tx.store.clear()
    for (const r of recs) await tx.store.put(r)
    await tx.done
  },
  async outbox() {
    return (await db()).getAll('outbox')
  },
  async addOutbox(e: OutboxEntry) {
    await (await db()).put('outbox', e)
  },
  async removeOutbox(id: string) {
    await (await db()).delete('outbox', id)
  },
  async getMeta<T>(key: string): Promise<T | undefined> {
    return ((await (await db()).get('meta', key))?.value as T | undefined)
  },
  async setMeta(key: string, value: unknown) {
    await (await db()).put('meta', { key, value })
  },
  /** Wipes everything cached on this device (used on sign-out and delete-everything). */
  async clearAll() {
    const d = await db()
    for (const s of ['records', 'outbox', 'meta'] as const) await d.clear(s)
  },
}

export const cachedVaultMeta = {
  get: () => localdb.getMeta<{ uid: string; meta: VaultMeta }>('vault'),
  set: (uid: string, meta: VaultMeta) => localdb.setMeta('vault', { uid, meta }),
}
