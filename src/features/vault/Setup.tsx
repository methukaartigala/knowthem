import { useState } from 'react'
import { Check, Copy, Download, Lock } from 'lucide-react'
import { type CreatedVault, MIN_PASSPHRASE_LENGTH, createVault, passphraseLength } from '../../crypto'
import { BottomActions, Button, ErrorText, Field, IconBadge, Input, Notice, Screen, TopBar, cx } from '../../components/ui'
import { useSession } from '../../store/session'

/** Rough guide only. The hard rule (12+ characters) is enforced by createVault. */
function strength(pass: string): { level: 0 | 1 | 2 | 3 | 4; label: string } {
  const n = passphraseLength(pass)
  if (!n) return { level: 0, label: '' }
  if (n < MIN_PASSPHRASE_LENGTH) return { level: 1, label: 'Weak' }
  if (n < 16) return { level: 2, label: 'Okay' }
  if (n < 20) return { level: 3, label: 'Strong' }
  return { level: 4, label: 'Strong' }
}

export function Setup() {
  const finishSetup = useSession((s) => s.finishSetup)
  const signOut = useSession((s) => s.signOut)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [vault, setVault] = useState<CreatedVault | null>(null)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)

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
    const blob = new Blob([`KnowThem recovery key\n\n${vault!.recoveryKey}\n\nKeep this somewhere safe and private.\n`], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'knowthem-recovery-key.txt'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (vault) {
    const groups = vault.recoveryKey.split('-')
    return (
      <Screen>
        <TopBar onBack={() => { setVault(null); setSaved(false) }} backLabel="Back to passphrase">
          <span className="text-label text-ink-muted">Step 2 of 2</span>
        </TopBar>
        <h1 className="mt-7 font-serif text-title">Save your recovery key</h1>
        <p className="mt-2 text-ink-muted">
          If you forget your passphrase, this is the only way back in. We can't reset it for you.
        </p>

        <div className="mt-5 rounded-md bg-surface p-4.5 shadow-card">
          {/* The whole key stays in one element (screen readers, tests); the grid is just the visual layout. */}
          <ol data-testid="recovery-key" aria-label={`Recovery key: ${vault.recoveryKey}`} className="grid grid-cols-3 gap-2">
            {groups.map((g, i) => (
              <li key={i} className="flex h-8.5 items-center gap-1.5 rounded-sm bg-bg px-2.5">
                <span className="text-caption text-ink-faint">{i + 1}</span>
                <span className="font-mono text-label tracking-wide">{g}</span>
              </li>
            ))}
          </ol>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => { void navigator.clipboard?.writeText(vault.recoveryKey); setCopied(true) }}>
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy'}
            </Button>
            <Button variant="secondary" size="sm" onClick={download}><Download size={18} /> Download</Button>
          </div>
        </div>

        <Notice tone="honey" className="mt-4 [&_div]:text-ink">
          Store it somewhere safe and offline — a notebook or a password manager. Don't screenshot it into your camera roll.{' '}
          <strong className="font-semibold">If you forget your passphrase and lose this key, your data is gone for good.</strong>{' '}
          Nobody — not us, not Google — can recover it.
        </Notice>

        <BottomActions>
          <label className="mb-4 flex cursor-pointer items-center gap-3 text-body font-semibold">
            <input type="checkbox" className="peer sr-only" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span
              aria-hidden
              className={cx(
                'flex size-6 shrink-0 items-center justify-center rounded-[7px] border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-primary',
                saved ? 'border-primary bg-primary text-on-primary' : 'border-border bg-surface',
              )}
            >
              {saved && <Check size={16} strokeWidth={3} />}
            </span>
            I've saved my recovery key
          </label>
          <ErrorText>{error}</ErrorText>
          <Button disabled={!saved || busy} onClick={finish}>{busy ? 'Saving…' : 'Open my vault'}</Button>
        </BottomActions>
      </Screen>
    )
  }

  const s = strength(pass)
  return (
    <Screen as="form" onSubmit={create}>
      <TopBar onBack={signOut} backLabel="Back to sign in">
        <span className="text-label text-ink-muted">Step 1 of 2</span>
      </TopBar>
      <div className="mt-7"><IconBadge><Lock size={26} /></IconBadge></div>
      <h1 className="mt-5 font-serif text-title">Lock your vault</h1>
      <p className="mt-2 text-ink-muted">
        This passphrase encrypts everything on this device. It's separate from Google and never leaves your phone.
        You'll type it each time you open the app.
      </p>

      <Field
        className="mt-7"
        label="Passphrase"
        hint={`A short sentence is easy to remember and hard to guess. At least ${MIN_PASSPHRASE_LENGTH} characters.`}
      >
        <Input type="password" autoComplete="new-password" placeholder="my cat eats rice at 7" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      <div className="mt-3 flex items-center gap-1.5" aria-live="polite">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cx('h-1.5 flex-1 rounded-pill', s.level >= i ? (s.level === 1 ? 'bg-primary' : 'bg-sage') : 'bg-surface-warm')} />
        ))}
        <span className={cx('w-12 text-right text-label', s.level === 1 ? 'text-primary-dark' : 'text-sage')}>{s.label}</span>
      </div>
      <Field className="mt-5" label="Type it again">
        <Input type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
      </Field>

      <BottomActions>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Continue'}</Button>
      </BottomActions>
    </Screen>
  )
}
