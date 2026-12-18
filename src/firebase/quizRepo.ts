// Firestore access for quizzes. Like repo.ts: ciphertext in, ciphertext out. Every function takes the Firestore
// instance to use, so the owner (Google session) and the quiz taker (separate anonymous session) can share it.
import {
  type Firestore, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import type { Sealed } from '../crypto'

export interface QuizDoc extends Sealed {
  ownerUid: string
  createdAt: number
  expiresAt: number
  open: boolean
}

export interface ResponseDoc extends Sealed {
  id: string
  createdAt: number
}

const quizRef = (db: Firestore, id: string) => doc(db, 'quizzes', id)
const responsesCol = (db: Firestore, quizId: string) => collection(db, 'quizzes', quizId, 'responses')

// Fields are copied out explicitly so nothing extra can ever reach the server.
export const createQuiz = (db: Firestore, id: string, q: QuizDoc) =>
  setDoc(quizRef(db, id), {
    ownerUid: q.ownerUid, iv: q.iv, ciphertext: q.ciphertext, createdAt: q.createdAt, expiresAt: q.expiresAt, open: q.open,
  })

/** null when it doesn't exist, was closed or has expired (the rules deny reading it, so those look the same). */
export async function getQuiz(db: Firestore, id: string): Promise<QuizDoc | null> {
  try {
    const snap = await getDoc(quizRef(db, id))
    return snap.exists() ? (snap.data() as QuizDoc) : null
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return null
    throw e
  }
}

export const closeQuiz = (db: Firestore, id: string) => updateDoc(quizRef(db, id), { open: false })

/** The friend's answers: written once (the document id is their own uid) and unreadable by anyone but the owner. */
export const submitResponse = (db: Firestore, quizId: string, uid: string, sealed: Sealed) =>
  setDoc(doc(responsesCol(db, quizId), uid), { iv: sealed.iv, ciphertext: sealed.ciphertext, createdAt: Date.now() })

export async function listResponses(db: Firestore, quizId: string): Promise<ResponseDoc[]> {
  const snap = await getDocs(responsesCol(db, quizId))
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResponseDoc, 'id'>) }))
}

/** Deletes a quiz and everything friends sent for it. */
export async function deleteQuiz(db: Firestore, id: string) {
  const resp = await getDocs(responsesCol(db, id))
  for (let i = 0; i < resp.docs.length; i += 400) {
    const batch = writeBatch(db)
    resp.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
  await deleteDoc(quizRef(db, id))
}

/** Every quiz I own, including closed and expired ones. Used by "delete everything". */
export async function deleteAllQuizzes(db: Firestore, ownerUid: string) {
  const mine = await getDocs(query(collection(db, 'quizzes'), where('ownerUid', '==', ownerUid)))
  for (const d of mine.docs) await deleteQuiz(db, d.id)
}
