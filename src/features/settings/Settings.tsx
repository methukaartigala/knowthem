import { useState } from 'react'
import { Download, LogOut, Trash2 } from 'lucide-react'
import { Button, Card, ErrorText, Field, Input, Notice, Page } from '../../components/ui'
import { seedFakeData } from '../../dev/seed'
import { buildExport, decryptExport, parseExport } from '../../lib/backup'
import { useData } from '../../store/data'
import { localdb } from '../../store/localdb'
import { useSession } from '../../store/session'
import type { Settings as S } from '../../types'

export function Settings() {
  const { settings, put } = useData()
  const { meta, signOut, wipeEverything, user } = useSession()
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [secret, setSecret] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const set = (patch: Partial<S>) => put('settings', { ...settings, ...patch })
  const num = (v: string, min: number, max: number, fb: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || fb))

  async function exportAll() {
    setErr(''); setMsg('')
    const blob = new Blob([JSON.stringify(buildExport(meta!, await localdb.all()))], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `knowthem-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMsg('Backup saved. It is encrypted — you will need your passphrase or recovery key to restore it.')
  }

  async function importFile() {
    setErr(''); setMsg('')
    try {
      const { items, skipped } = await decryptExport(parseExport(await file!.text()), secret, useRecovery ? 'recovery' : 'passphrase')
      for (const i of items) await useData.getState().put(i.type, i.value as never)
      setMsg(`Imported ${items.length} item(s)${skipped ? `, skipped ${skipped}` : ''}.`)
      setFile(null); setSecret('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Import failed.')
    }
  }

  return (
    <Page title="Me" eyebrow="Settings">
      <Card className="mb-4 space-y-4">
        <h2 className="text-heading">Daily routine</h2>
        <Field label="Questions per day"><Input type="number" min={1} max={20} value={settings.dailyQuestionCount} onChange={(e) => set({ dailyQuestionCount: num(e.target.value, 1, 20, 5) })} /></Field>
        <Field label="Auto-lock after (minutes idle)"><Input type="number" min={1} max={60} value={settings.autoLockMinutes} onChange={(e) => set({ autoLockMinutes: num(e.target.value, 1, 60, 10) })} /></Field>
      </Card>

      <Card className="mb-4">
        <h2 className="mb-1 text-heading">Backup</h2>
        <p className="mb-3 text-label font-normal text-ink-muted">One encrypted file. You need your passphrase or recovery key to restore it.</p>
        <Button variant="secondary" onClick={exportAll}><Download size={20} aria-hidden /> Export encrypted backup</Button>
        <hr className="my-4 border-border" />
        <Field label="Import a backup">
          <input type="file" accept="application/json,.json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-label font-normal text-ink-muted file:mr-3 file:h-9.5 file:rounded-sm file:border-0 file:bg-primary-soft file:px-3.5 file:text-label file:text-primary-dark" />
        </Field>
        {file && (<div className="mt-4 space-y-3">
          <Field label={useRecovery ? 'Recovery key of the vault it came from' : 'Passphrase of the vault it came from'}>
            <Input type={useRecovery ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-label font-normal"><input type="checkbox" className="size-4 accent-primary" checked={useRecovery} onChange={(e) => setUseRecovery(e.target.checked)} /> Use a recovery key instead</label>
          <Button onClick={importFile} disabled={!secret}>Import</Button>
        </div>)}
        <ErrorText>{err}</ErrorText>
        {msg && <Notice tone="sage" className="mt-3"><span role="status">{msg}</span></Notice>}
      </Card>

      {import.meta.env.DEV && (
        <Card className="mb-4">
          <h2 className="mb-3 text-heading">Developer</h2>
          <Button variant="ghost" onClick={seedFakeData}>Add fake sample friends</Button>
        </Card>
      )}

      <Card className="mb-4">
        <h2 className="text-heading">Account</h2>
        <p className="mb-3 text-label font-normal text-ink-muted">{user?.email}</p>
        <Button variant="ghost" onClick={signOut}><LogOut size={20} aria-hidden /> Sign out</Button>
        <p className="mt-2 text-caption text-ink-muted">Signing out also clears the copy stored on this device.</p>
      </Card>

      <Card className="border-[1.5px] border-primary-soft">
        <h2 className="mb-1 text-heading text-primary-dark">Delete everything</h2>
        <p className="mb-4 text-label font-normal text-ink-muted">Permanently deletes all your friends, answers, memories and your vault from the server and this device. There is no undo.</p>
        <Field label="Type DELETE to confirm"><Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></Field>
        <Button variant="danger" className="mt-4" disabled={confirmText !== 'DELETE'} onClick={async () => {
          try { await wipeEverything() } catch (e) { setErr(e instanceof Error ? e.message : 'Could not delete. Check your connection.') }
        }}><Trash2 size={20} aria-hidden /> Delete everything</Button>
      </Card>
    </Page>
  )
}
