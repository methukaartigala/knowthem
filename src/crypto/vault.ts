import { type Sealed, DecryptError, importAesKey, open, randomBytes, seal } from './aes'
import { fromBase64Url, fromBase32, toBase32, toBase64Url } from './encoding'

export const DEFAULT_ITERATIONS = 600_000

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

async function deriveKek(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

const WRAP_AAD = 'circle:dek:v1'

async function wrapDek(rawDek: Uint8Array<ArrayBuffer>, kek: CryptoKey): Promise<Sealed> {
  return seal(kek, rawDek, WRAP_AAD)
}

async function unwrapDek(sealed: Sealed, kek: CryptoKey): Promise<CryptoKey> {
  const raw = await open(kek, sealed, WRAP_AAD)
  return importAesKey(raw, false) // non-extractable: the raw DEK can never be read back out
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  return toBase32(bytes).match(/.{1,4}/g)!.join('-')
}

export interface CreatedVault {
  meta: VaultMeta
  dek: CryptoKey
  /** Shown to the user once. Never stored anywhere. */
  recoveryKey: string
}

export async function createVault(passphrase: string, iterations = DEFAULT_ITERATIONS): Promise<CreatedVault> {
  const rawDek = randomBytes(32)
  const salt = randomBytes(16)
  const recoveryBytes = randomBytes(32)

  const kek = await deriveKek(passphrase, salt, iterations)
  const recoveryKek = await importAesKey(recoveryBytes)

  const meta: VaultMeta = {
    version: 1,
    salt: toBase64Url(salt),
    iterations,
    wrappedDekPass: await wrapDek(rawDek, kek),
    wrappedDekRecovery: await wrapDek(rawDek, recoveryKek),
  }
  const dek = await importAesKey(rawDek, false)
  rawDek.fill(0)
  return { meta, dek, recoveryKey: formatRecoveryKey(recoveryBytes) }
}

export async function unlockWithPassphrase(meta: VaultMeta, passphrase: string): Promise<CryptoKey> {
  const kek = await deriveKek(passphrase, fromBase64Url(meta.salt), meta.iterations)
  try {
    return await unwrapDek(meta.wrappedDekPass, kek)
  } catch (e) {
    if (e instanceof DecryptError) throw new WrongPassphraseError()
    throw e
  }
}

export async function unlockWithRecoveryKey(meta: VaultMeta, recoveryKey: string): Promise<CryptoKey> {
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = fromBase32(recoveryKey)
  } catch {
    throw new WrongRecoveryKeyError()
  }
  if (bytes.length !== 32) throw new WrongRecoveryKeyError()
  try {
    return await unwrapDek(meta.wrappedDekRecovery, await importAesKey(bytes))
  } catch (e) {
    if (e instanceof DecryptError) throw new WrongRecoveryKeyError()
    throw e
  }
}

/**
 * Set a new passphrase after unlocking with the recovery key (or the old passphrase).
 * Needs the raw DEK, so it re-derives it from the recovery key.
 */
export async function rewrapWithNewPassphrase(
  meta: VaultMeta,
  recoveryKey: string,
  newPassphrase: string,
  iterations = DEFAULT_ITERATIONS,
): Promise<{ meta: VaultMeta; dek: CryptoKey }> {
  const bytes = fromBase32(recoveryKey)
  const recoveryKek = await importAesKey(bytes)
  let rawDek: Uint8Array<ArrayBuffer>
  try {
    rawDek = await open(recoveryKek, meta.wrappedDekRecovery, WRAP_AAD)
  } catch {
    throw new WrongRecoveryKeyError()
  }
  const salt = randomBytes(16)
  const kek = await deriveKek(newPassphrase, salt, iterations)
  const next: VaultMeta = {
    ...meta,
    salt: toBase64Url(salt),
    iterations,
    wrappedDekPass: await wrapDek(rawDek, kek),
  }
  const dek = await importAesKey(rawDek, false)
  rawDek.fill(0)
  return { meta: next, dek }
}
