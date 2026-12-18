import { createVault, encryptRecord } from '../crypto'
import { buildExport, decryptExport, parseExport } from './backup'

describe('export / import', () => {
  it('exports only ciphertext and imports with the source vault passphrase', async () => {
    const src = await createVault('source passphrase', 1000)
    const recs = [await encryptRecord(src.dek, 'friend', { id: 'f1', name: 'Fake Friend' }), await encryptRecord(src.dek, 'settings', { id: 'settings' })]
    const text = JSON.stringify(buildExport(src.meta, recs))
    expect(text).not.toContain('Fake Friend')
    const { items, skipped } = await decryptExport(parseExport(text), 'source passphrase')
    expect(items).toEqual([{ type: 'friend', value: { id: 'f1', name: 'Fake Friend' } }])
    expect(skipped).toBe(1) // settings are not imported
  })
  it('rejects a wrong passphrase, accepts the recovery key, and rejects non-exports', async () => {
    const src = await createVault('source passphrase', 1000)
    const file = buildExport(src.meta, [])
    await expect(decryptExport(file, 'nope nope nope')).rejects.toThrow(/not correct/)
    await expect(decryptExport(file, src.recoveryKey, 'recovery')).resolves.toBeTruthy()
    expect(() => parseExport('{"a":1}')).toThrow(/isn't a KnowThem backup/)
    expect(() => parseExport('garbage')).toThrow(/isn't a KnowThem backup/)
  })
})
