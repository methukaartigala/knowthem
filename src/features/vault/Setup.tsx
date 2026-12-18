import { useState } from 'react'
import { type CreatedVault, MIN_PASSPHRASE_LENGTH, createVault, passphraseLength } from '../../crypto'
import { Button, ErrorText, Field, Input } from '../../components/ui'
import { useSession } from '../../store/session'

export function Setup() {
  const finishSetup = useSession((s) => s.finishSetup)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [vault, setVault] = useState<CreatedVault | null>(null)
  const [saved, setSaved] = useState(false)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (passphraseLength(pass) < MIN_PASSPHRASE_LENGTH) return setError(`Use at least ${MIN_PASSPHRASE_LENGTH} characters. A few random words works well.`)
    if (pass !== pass2) return setError("The two passphrases don't match.")
    setBusy(true)
    try {
      setVault(await createVault(pass))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your vault.')
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    if (!vault) return
    setBusy(true)
    setError('')
    try {
      await finishSetup(vault.meta, vault.dek)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your vault. Check your connection and try again.')
      setBusy(false)
    }
  }

  function download() {
    const blob = new Blob([`Circle recovery key\n\n${vault!.recoveryKey}\n\nKeep this somewhere safe and private.\n`], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'circle-recovery-key.txt'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (vault) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="mb-2 text-2xl font-semibold">Save your recovery key</h1>
        <p className="mb-3 text-slate-600 dark:text-slate-300">
          This is the only way back in if you forget your passphrase. We can't see it and we can't reset it.
        </p>
        <p className="mb-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
          <strong>If you forget your passphrase and lose this key, your data is gone for good.</strong> Nobody — not
          us, not Google — can recover it.
        </p>
        <code data-testid="recovery-key" className="mb-3 block break-all rounded-lg bg-slate-100 p-3 text-center font-mono text-lg dark:bg-slate-800">
          {vault.recoveryKey}
        </code>
        <div className="mb-4 flex gap-2">
          <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(vault.recoveryKey)}>Copy</Button>
          <Button variant="secondary" onClick={download}>Download</Button>
        </div>
        <label className="mb-4 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 size-5" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          <span>I have saved my recovery key somewhere safe, and I understand it won't be shown again.</span>
        </label>
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={!saved || busy} onClick={finish}>{busy ? 'Saving…' : 'Finish setup'}</Button>
      </main>
    )
  }

  return (
    <form onSubmit={create} className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-2xl font-semibold">Choose a passphrase</h1>
      <p className="mb-4 text-slate-600 dark:text-slate-300">
        This passphrase locks your data on this device. It is separate from your Google account and is never sent
        anywhere. You'll type it each time you open the app.
      </p>
      <Field label="Passphrase" hint={`At least ${MIN_PASSPHRASE_LENGTH} characters.`}>
        <Input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      <Field label="Type it again">
        <Input type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Creating…' : 'Continue'}</Button>
    </form>
  )
}
