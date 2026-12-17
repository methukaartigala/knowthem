import { type Sealed, openJson, sealJson } from './aes'

/** The only shape that ever reaches Firestore / IndexedDB for user data. */
export interface EncryptedRecord extends Sealed {
  id: string
  type: string
  updatedAt: number
  version: number
}

export const RECORD_VERSION = 1

// id, type and version are bound to the ciphertext so records can't be swapped or retyped undetected.
const aadFor = (id: string, type: string, version: number) => `circle:rec:${version}:${type}:${id}`

export async function encryptRecord<T extends { id: string }>(
  dek: CryptoKey,
  type: string,
  payload: T,
  updatedAt = Date.now(),
): Promise<EncryptedRecord> {
  const sealed = await sealJson(dek, payload, aadFor(payload.id, type, RECORD_VERSION))
  return { id: payload.id, type, updatedAt, version: RECORD_VERSION, ...sealed }
}

export async function decryptRecord<T>(dek: CryptoKey, rec: EncryptedRecord): Promise<T> {
  return openJson<T>(dek, rec, aadFor(rec.id, rec.type, rec.version))
}
