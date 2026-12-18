import { fromBase64Url, toBase64Url } from './encoding'

export interface Sealed {
  iv: string
  ciphertext: string
}

const enc = new TextEncoder()
const dec = new TextDecoder()

export class DecryptError extends Error {
  constructor(message = 'Could not decrypt (wrong key or data was changed)') {
    super(message)
    this.name = 'DecryptError'
  }
}

/** Encrypt bytes with AES-GCM and a fresh random 12-byte IV. `aad` is authenticated, not encrypted. */
export async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>, aad?: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const params: AesGcmParams = { name: 'AES-GCM', iv }
  if (aad !== undefined) params.additionalData = enc.encode(aad)
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, key, data))
  return { iv: toBase64Url(iv), ciphertext: toBase64Url(ct) }
}

export async function open(key: CryptoKey, sealed: Sealed, aad?: string): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const params: AesGcmParams = { name: 'AES-GCM', iv: fromBase64Url(sealed.iv) }
    if (aad !== undefined) params.additionalData = enc.encode(aad)
    return new Uint8Array(await crypto.subtle.decrypt(params, key, fromBase64Url(sealed.ciphertext)))
  } catch {
    throw new DecryptError()
  }
}

export async function sealJson(key: CryptoKey, value: unknown, aad?: string): Promise<Sealed> {
  return seal(key, enc.encode(JSON.stringify(value)), aad)
}

export async function openJson<T>(key: CryptoKey, sealed: Sealed, aad?: string): Promise<T> {
  return JSON.parse(dec.decode(await open(key, sealed, aad))) as T
}

/** Always non-extractable: once imported, a key's raw bytes can't be read back out. */
export async function importAesKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n))
}
