import { useState } from 'react'
import { Button, ErrorText, Field, Input } from '../../components/ui'
import { useSession } from '../../store/session'
import { MIN_PASSPHRASE_LENGTH, passphraseLength } from '../../crypto'

export function Unlock() {
  const { unlock, recover, signOut, user } = useSession()
  const [mode, setMode] = useState<'pass' | 'recovery'>('pass')
  const [pass, setPass] = useState('')
  const [rk, setRk] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
    <form onSubmit={submit} className="mx-auto max-w-md p-6 pt-16">
      <h1 className="mb-1 text-2xl font-semibold">Unlock</h1>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Signed in as {user?.email}</p>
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
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? 'Unlocking…' : mode === 'pass' ? 'Unlock' : 'Unlock and set new passphrase'}
      </Button>
      <div className="mt-3 flex justify-between">
        <Button type="button" variant="ghost" onClick={() => { setMode(mode === 'pass' ? 'recovery' : 'pass'); setError('') }}>
          {mode === 'pass' ? 'Use recovery key' : 'Use passphrase'}
        </Button>
        <Button type="button" variant="ghost" onClick={signOut}>Sign out</Button>
      </div>
    </form>
  )
}
