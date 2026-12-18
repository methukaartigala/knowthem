import {
  type EncryptedRecord, type VaultMeta, WrongPassphraseError,
  decryptRecord, unlockWithPassphrase, unlockWithRecoveryKey,
} from '../crypto'
import type { RecordType } from '../types'

/** An export is just the already-encrypted records plus the wrapped keys. It contains no plaintext. */
export interface ExportFile {
  /** Format marker from when the app was called Circle. Kept so older backups still import. */
  app: 'circle'
  format: 1
  exportedAt: number
  vaultMeta: VaultMeta
  records: EncryptedRecord[]
}

export const buildExport = (vaultMeta: VaultMeta, records: EncryptedRecord[]): ExportFile => ({
  app: 'circle', format: 1, exportedAt: Date.now(), vaultMeta, records,
})

export function parseExport(text: string): ExportFile {
  let f: unknown
  try { f = JSON.parse(text) } catch { throw new Error("That file isn't a KnowThem backup.") }
  const x = f as Partial<ExportFile>
  if (x?.app !== 'circle' || x.format !== 1 || !x.vaultMeta || !Array.isArray(x.records)) throw new Error("That file isn't a KnowThem backup.")
  return x as ExportFile
}

const importable: RecordType[] = ['friend', 'memory', 'answer', 'dailyLog', 'quiz', 'comparison']

/** Unlock the export with the passphrase (or recovery key) of the vault it came from, and decrypt its records. */
export async function decryptExport(file: ExportFile, secret: string, kind: 'passphrase' | 'recovery' = 'passphrase') {
  const dek = kind === 'recovery' ? await unlockWithRecoveryKey(file.vaultMeta, secret) : await unlockWithPassphrase(file.vaultMeta, secret)
  const items: { type: RecordType; value: { id: string } }[] = []
  let skipped = 0
  for (const r of file.records) {
    if (!importable.includes(r.type as RecordType)) { skipped++; continue }
    try { items.push({ type: r.type as RecordType, value: await decryptRecord<{ id: string }>(dek, r) }) } catch { skipped++ }
  }
  return { items, skipped }
}

export { WrongPassphraseError }
