import { DecryptError, decryptRecord, encryptRecord, fromBase64Url, toBase64Url, type EncryptedRecord } from '.'
import {
  WrongPassphraseError,
  WrongRecoveryKeyError,
  createVault,
  rewrapWithNewPassphrase,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
  DEFAULT_ITERATIONS,
} from '.'

const FAST = 1000 // test-only; production default is asserted below
const friend = { id: 'f1', name: 'Test Friend', birthday: '2000-01-02' }

describe('vault', () => {
  it('defaults to 600,000 PBKDF2 iterations and stores no plaintext key', async () => {
    expect(DEFAULT_ITERATIONS).toBe(600_000)
    const { meta } = await createVault('correct horse battery', FAST)
    expect(meta.salt).toHaveLength(22) // 16 bytes base64url
    expect(JSON.stringify(meta)).not.toContain('correct horse')
  })

  it('round-trips a record with the passphrase-unlocked key', async () => {
    const { meta, dek } = await createVault('correct horse battery', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const dek2 = await unlockWithPassphrase(meta, 'correct horse battery')
    expect(await decryptRecord(dek2, rec)).toEqual(friend)
  })

  it('fails with the wrong passphrase', async () => {
    const { meta } = await createVault('correct horse battery', FAST)
    await expect(unlockWithPassphrase(meta, 'wrong passphrase')).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it('unlocks with the recovery key (any dash/case formatting) and gets the same DEK', async () => {
    const { meta, dek, recoveryKey } = await createVault('correct horse battery', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const messy = recoveryKey.toLowerCase().replace(/-/g, ' ')
    const dek2 = await unlockWithRecoveryKey(meta, messy)
    expect(await decryptRecord(dek2, rec)).toEqual(friend)
  })

  it('rejects a wrong or malformed recovery key', async () => {
    const { meta, recoveryKey } = await createVault('correct horse battery', FAST)
    const other = (await createVault('x'.repeat(10), FAST)).recoveryKey
    await expect(unlockWithRecoveryKey(meta, other)).rejects.toBeInstanceOf(WrongRecoveryKeyError)
    await expect(unlockWithRecoveryKey(meta, '!!!')).rejects.toBeInstanceOf(WrongRecoveryKeyError)
    await expect(unlockWithRecoveryKey(meta, recoveryKey.slice(0, 20))).rejects.toBeInstanceOf(WrongRecoveryKeyError)
  })

  it('can set a new passphrase via the recovery key; old one stops working', async () => {
    const { meta, dek, recoveryKey } = await createVault('old passphrase 1', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const { meta: meta2 } = await rewrapWithNewPassphrase(meta, recoveryKey, 'new passphrase 2', FAST)
    await expect(unlockWithPassphrase(meta2, 'old passphrase 1')).rejects.toBeInstanceOf(WrongPassphraseError)
    expect(await decryptRecord(await unlockWithPassphrase(meta2, 'new passphrase 2'), rec)).toEqual(friend)
  })

  it('does not expose the raw DEK (non-extractable)', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    expect(dek.extractable).toBe(false)
  })
})

describe('records', () => {
  it('keeps plaintext out of the stored record', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    expect(Object.keys(rec).sort()).toEqual(['ciphertext', 'id', 'iv', 'type', 'updatedAt', 'version'])
    expect(JSON.stringify(rec)).not.toContain('Test Friend')
  })

  it('detects tampered ciphertext', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const bytes = fromBase64Url(rec.ciphertext)
    bytes[0] = bytes[0]! ^ 1
    await expect(decryptRecord(dek, { ...rec, ciphertext: toBase64Url(bytes) })).rejects.toBeInstanceOf(DecryptError)
  })

  it('detects a swapped IV, and records moved to another id or type', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    const a = await encryptRecord(dek, 'friend', friend)
    const b = await encryptRecord(dek, 'friend', { ...friend, id: 'f2' })
    await expect(decryptRecord(dek, { ...a, iv: b.iv })).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptRecord(dek, { ...a, id: 'f2' })).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptRecord(dek, { ...a, type: 'memory' } as EncryptedRecord)).rejects.toBeInstanceOf(DecryptError)
  })

  it('never reuses an IV', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    const ivs = new Set<string>()
    for (let i = 0; i < 500; i++) ivs.add((await encryptRecord(dek, 'friend', friend)).iv)
    expect(ivs.size).toBe(500)
  })

  it('encrypting the same payload twice gives different ciphertext', async () => {
    const { dek } = await createVault('correct horse battery', FAST)
    const [a, b] = [await encryptRecord(dek, 'friend', friend), await encryptRecord(dek, 'friend', friend)]
    expect(a.ciphertext).not.toBe(b.ciphertext)
  })
})
