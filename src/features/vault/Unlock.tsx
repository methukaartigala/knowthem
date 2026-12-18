import { useState } from 'react'
import { Lock, ShieldCheck } from 'lucide-react'
import { Button, ErrorText, Field, IconBadge, Input, Screen } from '../../components/ui'
import { useSession } from '../../store/session'
import { MIN_PASSPHRASE_LENGTH, passphraseLength } from '../../crypto'

export function Unlock() {
  const { unlock, recover, signOut, user } = useSession()
  const [mode, setMode] = useState<'pass' | 'recovery'>('pass')
  const [pass, setPass] = useState('')
  const [rk, setRk] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const firstName = user?.displayName?.trim().split(/\s+/)[0]

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (mode === 'recovery' && passphraseLength(pass) < MIN_PASSPHRASE_LENGTH) return setError(`New passphrase needs at least ${MIN_PASSPHRASE_LENGTH} characters.`)
    setBusy(true)
    try {
      if (mode === 'pass') await unlock(pass)
      else await recover(rk, pass)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock.')
      setBusy(false)
    }
  }

  return (
    <Screen as="form" onSubmit={submit}>
      <div className="mt-22 flex flex-col items-center text-center">
        <IconBadge round><Lock size={36} /></IconBadge>
        <h1 className="mt-6 font-serif text-title">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</h1>
        <p className="mt-2 text-ink-muted">
          {mode === 'pass'
            ? 'Enter your passphrase to unlock your people.'
            : 'Enter your recovery key, then choose a new passphrase.'}
        </p>
      </div>

      <div className="mt-8 space-y-4">
        {mode === 'recovery' && (
          <Field label="Recovery key">
            <Input value={rk} onChange={(e) => setRk(e.target.value)} autoCapitalize="characters" spellCheck={false} />
          </Field>
        )}
        <Field label={mode === 'pass' ? 'Passphrase' : 'Choose a new passphrase'}>
          <Input
            type="password"
            autoFocus
            autoComplete={mode === 'pass' ? 'current-password' : 'new-password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="mt-4" disabled={busy}>
        {busy ? 'Unlocking…' : mode === 'pass' ? 'Unlock' : 'Unlock and set new passphrase'}
      </Button>
      <div className="mt-2 flex justify-center">
        <Button variant="link" onClick={() => { setMode(mode === 'pass' ? 'recovery' : 'pass'); setError('') }}>
          {mode === 'pass' ? 'Use recovery key instead' : 'Use passphrase instead'}
        </Button>
      </div>

      <div className="mt-auto flex flex-col items-center gap-1 pt-8">
        <Button variant="link" className="text-ink-muted!" onClick={signOut}>
          {user?.email ? `Not ${user.email}? Sign out` : 'Sign out'}
        </Button>
        <p className="flex items-center gap-2 text-caption text-ink-faint">
          <ShieldCheck size={16} aria-hidden /> Locks itself when left idle
        </p>
      </div>
    </Screen>
  )
}
