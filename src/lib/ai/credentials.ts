/**
 * AES-256-GCM credential encryption for AI provider keys.
 * Server-only — never import from client components.
 *
 * Encryption key: AI_CONFIG_ENCRYPTION_KEY env var, 32 bytes as hex (64 chars).
 * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 *
 * Key rotation: decrypt all stored keys with the old master key, re-encrypt
 * with the new master key, and update AI_CONFIG_ENCRYPTION_KEY. If the master
 * key is lost, all stored provider credentials become unrecoverable.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

export const ENCRYPTION_KEY_LENGTH_BYTES = 32
const ALGORITHM = 'aes-256-gcm'
const NONCE_BYTES = 12

function parseKeyHex(keyHex: string): Buffer {
  if (!keyHex || !/^[0-9a-fA-F]+$/.test(keyHex)) {
    throw new Error('AI_CONFIG_ENCRYPTION_KEY must be a hex string')
  }
  const buf = Buffer.from(keyHex, 'hex')
  if (buf.length !== ENCRYPTION_KEY_LENGTH_BYTES) {
    throw new Error(
      `AI_CONFIG_ENCRYPTION_KEY must be ${ENCRYPTION_KEY_LENGTH_BYTES} bytes ` +
      `(${ENCRYPTION_KEY_LENGTH_BYTES * 2} hex chars); got ${buf.length} bytes`
    )
  }
  return buf
}

export function encryptCredential(
  plaintext: string,
  masterKeyHex: string
): { ciphertext: string; nonce: string; tag: string } {
  const key = parseKeyHex(masterKeyHex)
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, nonce)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    ciphertext: encrypted.toString('hex'),
    nonce: nonce.toString('hex'),
    tag: tag.toString('hex'),
  }
}

export function decryptCredential(
  ciphertextHex: string,
  nonceHex: string,
  tagHex: string,
  masterKeyHex: string
): string {
  const key = parseKeyHex(masterKeyHex)
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(nonceHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, 'hex')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

/**
 * Returns 'Key saved' when a credential exists, null otherwise.
 * Never returns anything derived from the ciphertext.
 */
export function redactKey(ciphertext: string | null | undefined): 'Key saved' | null {
  return ciphertext ? 'Key saved' : null
}

/**
 * Load the master encryption key from the environment.
 * Throws a safe actionable error if missing or malformed — never logs the key.
 */
export function loadEncryptionKey(): string {
  const key = process.env.AI_CONFIG_ENCRYPTION_KEY
  if (!key) {
    throw new Error(
      'AI_CONFIG_ENCRYPTION_KEY is not set. ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))" ' +
      'and add it to .env.local (never commit it).'
    )
  }
  // Validate before returning — throws if malformed
  parseKeyHex(key)
  return key
}
