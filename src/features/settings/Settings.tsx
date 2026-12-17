import { useState } from 'react'
import { Button, Card, ErrorText, Field, Input, Page } from '../../components/ui'
import { seedFakeData } from '../../dev/seed'
import { buildExport, decryptExport, parseExport } from '../../lib/backup'
import { useData } from '../../store/data'
import { localdb } from '../../store/localdb'
import { useSession } from '../../store/session'
import type { Settings as S } from '../../types'

const selectCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-800'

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
    a.download = `circle-backup-${new Date().toISOString().slice(0, 10)}.json`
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
    <Page title="Settings">
      <Card className="mb-4">
        <Field label="Theme">
          <select className={selectCls} value={settings.theme} onChange={(e) => set({ theme: e.target.value as S['theme'] })}>
            <option value="system">Match my device</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </Field>
        <Field label="Daily questions"><Input type="number" min={1} max={20} value={settings.dailyQuestionCount} onChange={(e) => set({ dailyQuestionCount: num(e.target.value, 1, 20, 5) })} /></Field>
        <Field label="Auto-lock after (minutes idle)"><Input type="number" min={1} max={60} value={settings.autoLockMinutes} onChange={(e) => set({ autoLockMinutes: num(e.target.value, 1, 60, 10) })} /></Field>
      </Card>

      <Card className="mb-4">
        <h2 className="mb-2 font-semibold">Backup</h2>
        <Button variant="secondary" onClick={exportAll}>Export encrypted backup</Button>
        <hr className="my-4 border-slate-200 dark:border-slate-700" />
        <Field label="Import a backup"><input type="file" accept="application/json,.json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        {file && (<>
          <Field label={useRecovery ? 'Recovery key of the vault it came from' : 'Passphrase of the vault it came from'}>
            <Input type={useRecovery ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} />
          </Field>
          <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={useRecovery} onChange={(e) => setUseRecovery(e.target.checked)} /> Use a recovery key instead</label>
          <Button onClick={importFile} disabled={!secret}>Import</Button>
        </>)}
        <ErrorText>{err}</ErrorText>
        {msg && <p role="status" className="mt-2 text-sm text-green-700 dark:text-green-400">{msg}</p>}
      </Card>

      {import.meta.env.DEV && (
        <Card className="mb-4">
          <h2 className="mb-2 font-semibold">Developer</h2>
          <Button variant="secondary" onClick={seedFakeData}>Add fake sample friends</Button>
        </Card>
      )}

      <Card className="mb-4">
        <h2 className="mb-1 font-semibold">Account</h2>
        <p className="mb-2 text-sm text-slate-500">{user?.email}</p>
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
        <p className="mt-1 text-xs text-slate-500">Signing out also clears the copy stored on this device.</p>
      </Card>

      <Card className="border-red-300">
        <h2 className="mb-1 font-semibold text-red-700 dark:text-red-400">Delete everything</h2>
        <p className="mb-2 text-sm">Permanently deletes all your friends, answers, memories and your vault from the server and this device. There is no undo.</p>
        <Field label='Type DELETE to confirm'><Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></Field>
        <Button variant="danger" disabled={confirmText !== 'DELETE'} onClick={async () => {
          try { await wipeEverything() } catch (e) { setErr(e instanceof Error ? e.message : 'Could not delete. Check your connection.') }
        }}>Delete everything</Button>
      </Card>
    </Page>
  )
}
