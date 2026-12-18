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
import { FriendDetail } from './features/friends/FriendDetail'
import { FriendForm } from './features/friends/FriendForm'
import { FriendList } from './features/friends/FriendList'
import { Today } from './features/questions/Today'
import { QuizBuilder } from './features/quiz/QuizBuilder'
import { QuizDetail } from './features/quiz/QuizDetail'
import { QuizPage } from './features/quiz/QuizPage'
import { QuizResults } from './features/quiz/QuizResults'
import { Ranking } from './features/score/Ranking'
import { Settings } from './features/settings/Settings'

export function App() {
  if (!isFirebaseConfigured) return <ConfigMissing keys={missingConfigKeys} />
  // A friend's quiz link: no Google sign-in, no vault, and none of the owner's session code runs.
  if (location.pathname.startsWith('/q/')) return <QuizPage />
  return <ConfiguredApp />
}

function ConfiguredApp() {
  const { status, error, init, signOut } = useSession()
  useEffect(() => init(), [init])

  switch (status) {
    case 'loading':
      return <p className="px-gutter pt-top text-ink-muted" role="status">Loading…</p>
    case 'signedOut':
      return <SignIn />
    case 'needsSetup':
      return <Setup />
    case 'locked':
      return <Unlock />
    case 'error':
      return (
        <main className="mx-auto max-w-md px-gutter pt-top">
          <h1 className="mb-2 font-serif text-title">Couldn't load your vault</h1>
          <ErrorText>{error}</ErrorText>
          <div className="mt-4 space-y-3">
            <Button onClick={() => location.reload()}>Try again</Button>
            <Button variant="ghost" onClick={signOut}>Sign out</Button>
          </div>
        </main>
      )
    case 'unlocked':
      return (
        <BrowserRouter>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<FriendList />} />
              <Route path="friends/new" element={<FriendForm />} />
              <Route path="friends/:id" element={<FriendDetail />} />
              <Route path="friends/:id/edit" element={<FriendForm />} />
              <Route path="friends/:id/quiz/new" element={<QuizBuilder />} />
              <Route path="quizzes/:quizId" element={<QuizDetail />} />
              <Route path="quizzes/:quizId/results" element={<QuizResults />} />
              <Route path="ranking" element={<Ranking />} />
              <Route path="today" element={<Today />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<FriendList />} />
            </Route>
          </Routes>
        </BrowserRouter>
      )
  }
}
