const keys = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const

const env = import.meta.env as Record<string, string | undefined>

function isSet(v: string | undefined): v is string {
  return !!v && v.trim() !== '' && v !== 'REPLACE_ME'
}

export const missingConfigKeys: string[] = keys.filter((k) => !isSet(env[k]))
export const isFirebaseConfigured = missingConfigKeys.length === 0

export function getFirebaseConfig() {
  return {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  }
}
