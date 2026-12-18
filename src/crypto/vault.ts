import { type Sealed, DecryptError, importAesKey, open, randomBytes, seal } from './aes'
import { fromBase64Url, fromBase32, toBase32, toBase64Url } from './encoding'

/** CLAUDE.md §3: PBKDF2-SHA-256, 600,000 iterations, 16-byte salt. */
export const DEFAULT_ITERATIONS = 600_000
/** Refuse absurd iteration counts from stored meta, so a damaged or hostile doc can't hang the device. */
const MAX_ITERATIONS = 10_000_000
const SALT_BYTES = 16
const DEK_BYTES = 32
const RECOVERY_KEY_BYTES = 32

export const MIN_PASSPHRASE_LENGTH = 12

/** Stored in Firestore at users/{uid}/vault/meta. Contains no plaintext secrets. */
export interface VaultMeta {
  version: 1
  salt: string
  iterations: number
  wrappedDekPass: Sealed
  wrappedDekRecovery: Sealed
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('That passphrase is not correct.')
    this.name = 'WrongPassphraseError'
  }
}

export class WrongRecoveryKeyError extends Error {
  constructor() {
    super('That recovery key is not correct.')
    this.name = 'WrongRecoveryKeyError'
  }
}

export class WeakPassphraseError extends Error {
  constructor() {
    super(`Use at least ${MIN_PASSPHRASE_LENGTH} characters. A few random words works well.`)
    this.name = 'WeakPassphraseError'
  }
}

export class VaultDamagedError extends Error {
  constructor() {
    super('Your vault settings look damaged and cannot be used to unlock.')
    this.name = 'VaultDamagedError'
  }
}

const normalize = (passphrase: string) => passphrase.normalize('NFKC')

/** Length in characters (code points, after normalisation) — what the user sees, not UTF-16 units. */
export const passphraseLength = (passphrase: string) => [...normalize(passphrase)].length

function assertStrongEnough(passphrase: string) {
  if (passphraseLength(passphrase) < MIN_PASSPHRASE_LENGTH) throw new WeakPassphraseError()
}

const isSealed = (s: unknown, ctBytes: number): s is Sealed => {
  const x = s as Sealed
  try {
    return typeof x?.iv === 'string' && typeof x.ciphertext === 'string' &&
      fromBase64Url(x.iv).length === 12 && fromBase64Url(x.ciphertext).length === ctBytes
  } catch {
    return false
  }
}

/** Validate a VaultMeta read from the server before using any of it. */
export function assertVaultMeta(meta: unknown): asserts meta is VaultMeta {
  const m = meta as VaultMeta
  let saltOk = false
  try {
    saltOk = typeof m?.salt === 'string' && fromBase64Url(m.salt).length === SALT_BYTES
  } catch { /* falls through */ }
  const ok =
    saltOk && m.version === 1 &&
    Number.isInteger(m.iterations) && m.iterations >= 1 && m.iterations <= MAX_ITERATIONS &&
    isSealed(m.wrappedDekPass, DEK_BYTES + 16) && isSealed(m.wrappedDekRecovery, DEK_BYTES + 16)
  if (!ok) throw new VaultDamagedError()
}

async function deriveKek(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(passphrase)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

// Separate AAD per wrap, so the passphrase-wrapped and recovery-wrapped copies can't be swapped.
const AAD_PASS = 'circle:dek:pass:v1'
const AAD_RECOVERY = 'circle:dek:recovery:v1'

/** Unwraps to raw bytes. Callers must zero the result once done. */
async function unwrapRaw(sealed: Sealed, kek: CryptoKey, aad: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = await open(kek, sealed, aad)
  if (raw.length !== DEK_BYTES) throw new DecryptError()
  return raw
}

/** Imports the DEK as a non-extractable key: the raw DEK can never be read back out of it. */
async function toDek(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  try {
    return await importAesKey(raw)
  } finally {
    raw.fill(0)
  }
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  return toBase32(bytes).match(/.{1,4}/g)!.join('-')
}

/** Parse a recovery key typed in any case, with or without dashes/spaces. Throws WrongRecoveryKeyError. */
async function recoveryKek(recoveryKey: string): Promise<CryptoKey> {
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = fromBase32(recoveryKey)
  } catch {
    throw new WrongRecoveryKeyError()
  }
  if (bytes.length !== RECOVERY_KEY_BYTES) throw new WrongRecoveryKeyError()
  try {
    return await importAesKey(bytes)
  } finally {
    bytes.fill(0)
  }
}

async function unwrapWithRecovery(meta: VaultMeta, recoveryKey: string): Promise<Uint8Array<ArrayBuffer>> {
  assertVaultMeta(meta)
  const kek = await recoveryKek(recoveryKey)
  try {
    return await unwrapRaw(meta.wrappedDekRecovery, kek, AAD_RECOVERY)
  } catch (e) {
    if (e instanceof DecryptError) throw new WrongRecoveryKeyError()
    throw e
  }
}

export interface CreatedVault {
  meta: VaultMeta
  dek: CryptoKey
  /** Shown to the user once. Never stored anywhere. */
  recoveryKey: string
}

/** `iterations` may only be lowered in tests, to keep them fast. */
export async function createVault(passphrase: string, iterations = DEFAULT_ITERATIONS): Promise<CreatedVault> {
  assertStrongEnough(passphrase)
  const rawDek = randomBytes(DEK_BYTES)
  const salt = randomBytes(SALT_BYTES)
  const recoveryBytes = randomBytes(RECOVERY_KEY_BYTES)
  try {
    const recoveryKey = formatRecoveryKey(recoveryBytes)
    const kek = await deriveKek(passphrase, salt, iterations)
    const rKek = await importAesKey(recoveryBytes)
    const meta: VaultMeta = {
      version: 1,
      salt: toBase64Url(salt),
      iterations,
      wrappedDekPass: await seal(kek, rawDek, AAD_PASS),
      wrappedDekRecovery: await seal(rKek, rawDek, AAD_RECOVERY),
    }
    return { meta, dek: await toDek(rawDek), recoveryKey }
  } finally {
    rawDek.fill(0)
    recoveryBytes.fill(0)
  }
}

export async function unlockWithPassphrase(meta: VaultMeta, passphrase: string): Promise<CryptoKey> {
  assertVaultMeta(meta)
  const kek = await deriveKek(passphrase, fromBase64Url(meta.salt), meta.iterations)
  try {
    return await toDek(await unwrapRaw(meta.wrappedDekPass, kek, AAD_PASS))
  } catch (e) {
    if (e instanceof DecryptError) throw new WrongPassphraseError()
    throw e
  }
}

export async function unlockWithRecoveryKey(meta: VaultMeta, recoveryKey: string): Promise<CryptoKey> {
  return toDek(await unwrapWithRecovery(meta, recoveryKey))
}

/**
 * Set a new passphrase using the recovery key (used when the passphrase is forgotten).
 * The recovery-key wrap is left unchanged, so the same recovery key keeps working.
 */
export async function rewrapWithNewPassphrase(
  meta: VaultMeta,
  recoveryKey: string,
  newPassphrase: string,
  iterations = DEFAULT_ITERATIONS,
): Promise<{ meta: VaultMeta; dek: CryptoKey }> {
  assertStrongEnough(newPassphrase)
  const rawDek = await unwrapWithRecovery(meta, recoveryKey)
  try {
    const salt = randomBytes(SALT_BYTES)
    const kek = await deriveKek(newPassphrase, salt, iterations)
    const next: VaultMeta = {
      ...meta,
      salt: toBase64Url(salt),
      iterations,
      wrappedDekPass: await seal(kek, rawDek, AAD_PASS),
    }
    return { meta: next, dek: await importAesKey(rawDek) }
  } finally {
    rawDek.fill(0)
  }
}
