import {
  DEFAULT_ITERATIONS, DecryptError, MIN_PASSPHRASE_LENGTH, VaultDamagedError, WeakPassphraseError,
  WrongPassphraseError, WrongRecoveryKeyError, assertVaultMeta, createVault, decryptRecord, encryptRecord,
  fromBase64Url, rewrapWithNewPassphrase, toBase64Url, unlockWithPassphrase, unlockWithRecoveryKey,
  type EncryptedRecord, type VaultMeta,
} from '.'

// Test-only iteration count to keep the suite fast. The production path (600k) is exercised once below.
const FAST = 1000
const PASS = 'correct horse battery'
const friend = { id: 'f1', name: 'Test Friend', birthday: '2000-01-02' }

const flipByte = (b64: string, i = 0) => {
  const bytes = fromBase64Url(b64)
  const idx = i < 0 ? bytes.length + i : i
  bytes[idx] = bytes[idx]! ^ 1
  return toBase64Url(bytes)
}

// ---------------------------------------------------------------------------------------------
// CLAUDE.md §3 required tests: round-trip, wrong passphrase, recovery key, tampering, IV reuse.
// ---------------------------------------------------------------------------------------------

describe('§3 round-trip encrypt/decrypt', () => {
  it('a record encrypted with the setup key decrypts after a fresh passphrase unlock', async () => {
    const { meta, dek } = await createVault(PASS, FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    expect(await decryptRecord(await unlockWithPassphrase(meta, PASS), rec)).toEqual(friend)
  })

  it('round-trips unicode, nested and large payloads', async () => {
    const { dek } = await createVault(PASS, FAST)
    const payload = { id: 'x', text: 'Zoë 🎂 日本語', nested: { list: [1, null, true] }, big: 'a'.repeat(200_000) }
    expect(await decryptRecord(dek, await encryptRecord(dek, 'memory', payload))).toEqual(payload)
  })

  it('runs end to end with the production KDF settings (600k iterations)', async () => {
    const { meta, dek } = await createVault(PASS)
    expect(meta.iterations).toBe(600_000)
    expect(DEFAULT_ITERATIONS).toBe(600_000)
    const rec = await encryptRecord(dek, 'friend', friend)
    expect(await decryptRecord(await unlockWithPassphrase(meta, PASS), rec)).toEqual(friend)
  })
})

describe('§3 wrong passphrase fails', () => {
  it('rejects a wrong passphrase with WrongPassphraseError', async () => {
    const { meta } = await createVault(PASS, FAST)
    await expect(unlockWithPassphrase(meta, 'correct horse batterY')).rejects.toBeInstanceOf(WrongPassphraseError)
    await expect(unlockWithPassphrase(meta, '')).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it('a key unlocked from another vault cannot read this vault’s records', async () => {
    const a = await createVault(PASS, FAST)
    const b = await createVault(PASS, FAST) // same passphrase, different salt and DEK
    const rec = await encryptRecord(a.dek, 'friend', friend)
    await expect(decryptRecord(b.dek, rec)).rejects.toBeInstanceOf(DecryptError)
  })

  it('normalises the passphrase (NFKC), so the same text typed differently still unlocks', async () => {
    const { meta } = await createVault('caf\u00e9 au lait 1234', FAST) // é precomposed
    await expect(unlockWithPassphrase(meta, 'cafe\u0301 au lait 1234')).resolves.toBeTruthy() // e + combining accent
  })
})

describe('§3 recovery-key unlock works', () => {
  it('unlocks with the recovery key, however it is typed, and reads existing records', async () => {
    const { meta, dek, recoveryKey } = await createVault(PASS, FAST)
    expect(recoveryKey).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/) // 256-bit base32, grouped
    const rec = await encryptRecord(dek, 'friend', friend)
    const messy = ` ${recoveryKey.toLowerCase().replace(/-/g, ' ')} `
    expect(await decryptRecord(await unlockWithRecoveryKey(meta, messy), rec)).toEqual(friend)
  })

  it('rejects a wrong, truncated or malformed recovery key with WrongRecoveryKeyError', async () => {
    const { meta, recoveryKey } = await createVault(PASS, FAST)
    const other = (await createVault(PASS, FAST)).recoveryKey
    for (const bad of [other, recoveryKey.slice(0, 20), '!!!', '', 'AAAA-BBBB'])
      await expect(unlockWithRecoveryKey(meta, bad)).rejects.toBeInstanceOf(WrongRecoveryKeyError)
  })

  it('sets a new passphrase via the recovery key: old passphrase stops working, recovery key keeps working', async () => {
    const { meta, dek, recoveryKey } = await createVault('old passphrase 1', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const { meta: meta2, dek: dek2 } = await rewrapWithNewPassphrase(meta, recoveryKey, 'new passphrase 2', FAST)
    expect(meta2.salt).not.toBe(meta.salt)
    expect(meta2.wrappedDekRecovery).toEqual(meta.wrappedDekRecovery)
    await expect(unlockWithPassphrase(meta2, 'old passphrase 1')).rejects.toBeInstanceOf(WrongPassphraseError)
    expect(await decryptRecord(await unlockWithPassphrase(meta2, 'new passphrase 2'), rec)).toEqual(friend)
    expect(await decryptRecord(await unlockWithRecoveryKey(meta2, recoveryKey), rec)).toEqual(friend)
    expect(await decryptRecord(dek2, rec)).toEqual(friend)
  })

  it('re-wrapping with a malformed recovery key fails cleanly (regression)', async () => {
    const { meta } = await createVault(PASS, FAST)
    for (const bad of ['!!!', 'AAAA-BBBB'])
      await expect(rewrapWithNewPassphrase(meta, bad, 'new passphrase 2', FAST)).rejects.toBeInstanceOf(WrongRecoveryKeyError)
  })
})

describe('§3 tampered ciphertext fails', () => {
  it('detects a flipped bit anywhere in a record’s ciphertext or auth tag', async () => {
    const { dek } = await createVault(PASS, FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    for (const i of [0, 10, -1]) // start, middle, last byte (inside the GCM tag)
      await expect(decryptRecord(dek, { ...rec, ciphertext: flipByte(rec.ciphertext, i) })).rejects.toBeInstanceOf(DecryptError)
    await expect(decryptRecord(dek, { ...rec, ciphertext: rec.ciphertext.slice(0, -4) })).rejects.toBeInstanceOf(DecryptError)
  })

  it('detects a changed IV, and a record moved to another id, type or version', async () => {
    const { dek } = await createVault(PASS, FAST)
    const a = await encryptRecord(dek, 'friend', friend)
    const b = await encryptRecord(dek, 'friend', { ...friend, id: 'f2' })
    const tampered: EncryptedRecord[] = [
      { ...a, iv: b.iv }, { ...a, iv: flipByte(a.iv) }, { ...a, id: 'f2' }, { ...a, type: 'memory' }, { ...a, version: 2 },
    ]
    for (const t of tampered) await expect(decryptRecord(dek, t)).rejects.toBeInstanceOf(DecryptError)
  })

  it('detects a tampered wrapped DEK (passphrase and recovery copies)', async () => {
    const { meta, recoveryKey } = await createVault(PASS, FAST)
    const p = { ...meta, wrappedDekPass: { ...meta.wrappedDekPass, ciphertext: flipByte(meta.wrappedDekPass.ciphertext) } }
    const r = { ...meta, wrappedDekRecovery: { ...meta.wrappedDekRecovery, ciphertext: flipByte(meta.wrappedDekRecovery.ciphertext) } }
    await expect(unlockWithPassphrase(p, PASS)).rejects.toBeInstanceOf(WrongPassphraseError)
    await expect(unlockWithRecoveryKey(r, recoveryKey)).rejects.toBeInstanceOf(WrongRecoveryKeyError)
  })

  it('detects a changed salt or iteration count (the passphrase no longer derives the right key)', async () => {
    const { meta } = await createVault(PASS, FAST)
    await expect(unlockWithPassphrase({ ...meta, salt: flipByte(meta.salt) }, PASS)).rejects.toBeInstanceOf(WrongPassphraseError)
    await expect(unlockWithPassphrase({ ...meta, iterations: FAST + 1 }, PASS)).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it('each wrapped copy of the DEK only opens with its own secret (swapping them fails)', async () => {
    const { meta, recoveryKey } = await createVault(PASS, FAST)
    const swapped = { ...meta, wrappedDekPass: meta.wrappedDekRecovery, wrappedDekRecovery: meta.wrappedDekPass }
    await expect(unlockWithRecoveryKey(swapped, recoveryKey)).rejects.toBeInstanceOf(WrongRecoveryKeyError)
    await expect(unlockWithPassphrase(swapped, PASS)).rejects.toBeInstanceOf(WrongPassphraseError)
  })
})

describe('§3 IVs are never reused', () => {
  it('every record gets a fresh random 12-byte IV, even for identical payloads', async () => {
    const { dek } = await createVault(PASS, FAST)
    const recs = await Promise.all(Array.from({ length: 1000 }, () => encryptRecord(dek, 'friend', friend)))
    expect(recs.every((r) => fromBase64Url(r.iv).length === 12)).toBe(true)
    expect(new Set(recs.map((r) => r.iv)).size).toBe(recs.length)
    expect(new Set(recs.map((r) => r.ciphertext)).size).toBe(recs.length)
  })

  it('the passphrase wrap, the recovery wrap and records never share an IV', async () => {
    const { meta, dek, recoveryKey } = await createVault(PASS, FAST)
    const { meta: meta2 } = await rewrapWithNewPassphrase(meta, recoveryKey, 'another passphrase', FAST)
    const rec = await encryptRecord(dek, 'friend', friend)
    const ivs = [meta.wrappedDekPass.iv, meta.wrappedDekRecovery.iv, meta2.wrappedDekPass.iv, rec.iv]
    expect(new Set(ivs).size).toBe(ivs.length)
  })

  it('every vault gets its own 16-byte salt', async () => {
    const metas = await Promise.all(Array.from({ length: 20 }, () => createVault(PASS, FAST).then((v) => v.meta)))
    expect(metas.every((m) => fromBase64Url(m.salt).length === 16)).toBe(true)
    expect(new Set(metas.map((m) => m.salt)).size).toBe(metas.length)
  })
})

// ---------------------------------------------------------------------------------------------
// Other §3 rules: key handling, stored shapes, passphrase policy, meta validation.
// ---------------------------------------------------------------------------------------------

describe('key handling and stored shapes', () => {
  it('the in-memory DEK is non-extractable, so its raw bytes can never be read or persisted', async () => {
    const { meta, dek, recoveryKey } = await createVault(PASS, FAST)
    const keys = [dek, await unlockWithPassphrase(meta, PASS), await unlockWithRecoveryKey(meta, recoveryKey)]
    for (const k of keys) {
      expect(k.extractable).toBe(false)
      expect(k.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 })
      await expect(crypto.subtle.exportKey('raw', k)).rejects.toThrow()
    }
  })

  it('vault meta holds only salt, iterations and wrapped keys — no passphrase or recovery key', async () => {
    const { meta, recoveryKey } = await createVault(PASS, FAST)
    expect(Object.keys(meta).sort()).toEqual(['iterations', 'salt', 'version', 'wrappedDekPass', 'wrappedDekRecovery'])
    const json = JSON.stringify(meta)
    expect(json).not.toContain(PASS)
    expect(json).not.toContain(recoveryKey.replace(/-/g, ''))
  })

  it('a stored record has exactly {id, type, iv, ciphertext, updatedAt, version} and no plaintext', async () => {
    const { dek } = await createVault(PASS, FAST)
    const rec = await encryptRecord(dek, 'friend', friend, 1234)
    expect(Object.keys(rec).sort()).toEqual(['ciphertext', 'id', 'iv', 'type', 'updatedAt', 'version'])
    expect(rec).toMatchObject({ id: 'f1', type: 'friend', updatedAt: 1234, version: 1 })
    expect(JSON.stringify(rec)).not.toMatch(/Test Friend|2000-01-02/)
  })
})

describe('passphrase policy', () => {
  it(`requires at least ${MIN_PASSPHRASE_LENGTH} characters, counted as the user sees them`, async () => {
    expect(MIN_PASSPHRASE_LENGTH).toBe(12)
    await expect(createVault('a'.repeat(11), FAST)).rejects.toBeInstanceOf(WeakPassphraseError)
    await expect(createVault('🎂'.repeat(11), FAST)).rejects.toBeInstanceOf(WeakPassphraseError) // 22 UTF-16 units, 11 chars
    await expect(createVault('a'.repeat(12), FAST)).resolves.toBeTruthy()
  })

  it('also applies when setting a new passphrase with the recovery key', async () => {
    const { meta, recoveryKey } = await createVault(PASS, FAST)
    await expect(rewrapWithNewPassphrase(meta, recoveryKey, 'too short', FAST)).rejects.toBeInstanceOf(WeakPassphraseError)
  })
})

describe('vault meta validation', () => {
  it('accepts a real meta and rejects damaged or hostile ones before using them', async () => {
    const { meta } = await createVault(PASS, FAST)
    expect(() => assertVaultMeta(meta)).not.toThrow()
    const bad: unknown[] = [
      null,
      {},
      { ...meta, version: 2 },
      { ...meta, salt: toBase64Url(new Uint8Array(8)) },
      { ...meta, salt: '***' },
      { ...meta, iterations: 0 },
      { ...meta, iterations: 1.5 },
      { ...meta, iterations: 1e12 }, // would freeze the device
      { ...meta, wrappedDekPass: { iv: meta.wrappedDekPass.iv } },
      { ...meta, wrappedDekRecovery: { ...meta.wrappedDekRecovery, iv: toBase64Url(new Uint8Array(16)) } },
    ]
    for (const m of bad) expect(() => assertVaultMeta(m)).toThrow(VaultDamagedError)
    await expect(unlockWithPassphrase({ ...meta, iterations: 1e12 } as VaultMeta, PASS)).rejects.toBeInstanceOf(VaultDamagedError)
  })
})
