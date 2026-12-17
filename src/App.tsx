import { ConfigMissing } from './components/ConfigMissing'
import { isFirebaseConfigured, missingConfigKeys } from './firebase/config'

export function App() {
  if (!isFirebaseConfigured) return <ConfigMissing keys={missingConfigKeys} />
  return <main className="p-6">Circle</main>
}
