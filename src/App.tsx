import { useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ConfigMissing } from './components/ConfigMissing'
import { Shell } from './components/Shell'
import { Button, ErrorText } from './components/ui'
import { isFirebaseConfigured, missingConfigKeys } from './firebase/config'
import { Setup } from './features/vault/Setup'
import { SignIn } from './features/vault/SignIn'
import { Unlock } from './features/vault/Unlock'
import { useSession } from './store/session'
import { Home } from './Home'

export function App() {
  if (!isFirebaseConfigured) return <ConfigMissing keys={missingConfigKeys} />
  return <ConfiguredApp />
}

function ConfiguredApp() {
  const { status, error, init, signOut } = useSession()
  useEffect(() => init(), [init])

  switch (status) {
    case 'loading':
      return <p className="p-6 text-slate-500">Loading…</p>
    case 'signedOut':
      return <SignIn />
    case 'needsSetup':
      return <Setup />
    case 'locked':
      return <Unlock />
    case 'error':
      return (
        <main className="mx-auto max-w-md p-6">
          <h1 className="mb-2 text-xl font-semibold">Couldn't load your vault</h1>
          <ErrorText>{error}</ErrorText>
          <Button onClick={() => location.reload()}>Try again</Button>{' '}
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </main>
      )
    case 'unlocked':
      return (
        <BrowserRouter>
          <Routes>
            <Route element={<Shell />}>
              <Route path="*" element={<Home />} />
            </Route>
          </Routes>
        </BrowserRouter>
      )
  }
}
