import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth'
import { getAuthInstance } from './app'

export type AuthUser = Pick<User, 'uid' | 'displayName' | 'email'>

export const signInWithGoogle = () => signInWithPopup(getAuthInstance(), new GoogleAuthProvider())
export const signOutFirebase = () => fbSignOut(getAuthInstance())
export const watchAuth = (cb: (u: AuthUser | null) => void) => onAuthStateChanged(getAuthInstance(), cb)
