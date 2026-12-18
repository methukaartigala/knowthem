import { type FirebaseApp, getApps, initializeApp } from 'firebase/app'
import { type Auth, getAuth } from 'firebase/auth'
import { type Firestore, getFirestore } from 'firebase/firestore'
import { getFirebaseConfig, isFirebaseConfigured } from './config'

let app: FirebaseApp | undefined

function getApp(): FirebaseApp {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured')
  return (app ??= initializeApp(getFirebaseConfig()))
}

export const getAuthInstance = (): Auth => getAuth(getApp())
export const getDb = (): Firestore => getFirestore(getApp())

/**
 * A second, separate Firebase app for people taking a quiz. It has its own sign-in, so a friend's anonymous session
 * can never replace (or sign out) the owner's Google session if both happen in the same browser.
 */
function getQuizApp(): FirebaseApp {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured')
  return getApps().find((a) => a.name === 'quiz-taker') ?? initializeApp(getFirebaseConfig(), 'quiz-taker')
}

export const getQuizAuthInstance = (): Auth => getAuth(getQuizApp())
export const getQuizDb = (): Firestore => getFirestore(getQuizApp())
