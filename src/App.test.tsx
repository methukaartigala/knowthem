import { render, screen } from '@testing-library/react'

// Independent of whatever .env.local is on this machine.
vi.mock('./firebase/config', () => ({
  isFirebaseConfigured: false,
  missingConfigKeys: ['VITE_FIREBASE_API_KEY'],
  getFirebaseConfig: () => ({}),
}))

import { App } from './App'

it('shows a config-missing message instead of crashing when Firebase env is absent', () => {
  render(<App />)
  expect(screen.getByText(/Firebase isn't set up yet/i)).toBeInTheDocument()
  expect(screen.getByText('VITE_FIREBASE_API_KEY')).toBeInTheDocument()
})
