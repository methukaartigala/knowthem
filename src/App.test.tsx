import { render, screen } from '@testing-library/react'
import { App } from './App'

it('shows a config-missing message instead of crashing when Firebase env is absent', () => {
  render(<App />)
  expect(screen.getByText(/Firebase isn't set up yet/i)).toBeInTheDocument()
})
