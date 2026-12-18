// Firestore access. Ciphertext in, ciphertext out — nothing in this file ever sees plaintext user data.
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore'
import type { EncryptedRecord, VaultMeta } from '../crypto'
import { getDb } from './app'
import { deleteAllQuizzes } from './quizRepo'

const metaRef = (uid: string) => doc(getDb(), 'users', uid, 'vault', 'meta')
const recordsCol = (uid: string) => collection(getDb(), 'users', uid, 'records')

export async function getVaultMeta(uid: string): Promise<VaultMeta | null> {
  const snap = await getDoc(metaRef(uid))
  return snap.exists() ? (snap.data() as VaultMeta) : null
}

// Fields are copied out explicitly so an object carrying anything extra can never leak it to the server.
export const setVaultMeta = (uid: string, m: VaultMeta) =>
  setDoc(metaRef(uid), {
    version: m.version,
    salt: m.salt,
    iterations: m.iterations,
    wrappedDekPass: { iv: m.wrappedDekPass.iv, ciphertext: m.wrappedDekPass.ciphertext },
    wrappedDekRecovery: { iv: m.wrappedDekRecovery.iv, ciphertext: m.wrappedDekRecovery.ciphertext },
  })

export async function listRecords(uid: string): Promise<EncryptedRecord[]> {
  const snap = await getDocs(recordsCol(uid))
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EncryptedRecord, 'id'>) }))
}

export function putRecord(uid: string, rec: EncryptedRecord) {
  // The id lives in the document path. Only these five fields are ever written (CLAUDE.md §3).
  const { type, iv, ciphertext, updatedAt, version } = rec
  return setDoc(doc(recordsCol(uid), rec.id), { type, iv, ciphertext, updatedAt, version })
}

export const deleteRecord = (uid: string, id: string) => deleteDoc(doc(recordsCol(uid), id))

/** Deletes every record, every quiz (with its responses) and the vault meta for this user. */
export async function deleteEverything(uid: string) {
  await deleteAllQuizzes(getDb(), uid)
  const snap = await getDocs(recordsCol(uid))
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(getDb())
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
  await deleteDoc(metaRef(uid))
}
