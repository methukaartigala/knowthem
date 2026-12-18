import { GoogleAuthProvider, onAuthStateChanged, signInAnonymously, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth'
import { getAuthInstance, getQuizAuthInstance } from './app'

export type AuthUser = Pick<User, 'uid' | 'displayName' | 'email'>

export const signInWithGoogle = () => signInWithPopup(getAuthInstance(), new GoogleAuthProvider())
export const signOutFirebase = () => fbSignOut(getAuthInstance())
export const watchAuth = (cb: (u: AuthUser | null) => void) => onAuthStateChanged(getAuthInstance(), cb)

/** Quiz takers: a silent anonymous account on the separate quiz-taker app. Returns the uid (also their response id). */
export async function signInQuizTaker(): Promise<string> {
  const auth = getQuizAuthInstance()
  await auth.authStateReady()
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid
}
