import { type FirebaseApp, initializeApp } from 'firebase/app'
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
