/**
 * AES-256-GCM credential encryption tests.
 * All tests use a synthetic 32-byte key — no real vendor credentials.
 */
import { describe, it, expect } from 'vitest'
import {
  encryptCredential,
  decryptCredential,
  redactKey,
  ENCRYPTION_KEY_LENGTH_BYTES,
} from '@/lib/ai/credentials'

// Synthetic 32-byte key (hex) — never a real credential
const SYNTHETIC_KEY_HEX = 'a'.repeat(64) // 64 hex chars = 32 bytes

describe('encryptCredential / decryptCredential round-trip', () => {
  it('decrypts back to the original plaintext', () => {
    const { ciphertext, nonce, tag } = encryptCredential('sk-test-12345', SYNTHETIC_KEY_HEX)
    const result = decryptCredential(ciphertext, nonce, tag, SYNTHETIC_KEY_HEX)
    expect(result).toBe('sk-test-12345')
  })

  it('produces different ciphertext each call (random nonce)', () => {
    const a = encryptCredential('sk-test-12345', SYNTHETIC_KEY_HEX)
    const b = encryptCredential('sk-test-12345', SYNTHETIC_KEY_HEX)
    expect(a.nonce).not.toBe(b.nonce)
    expect(a.ciphertext).not.toBe(b.ciphertext)
  })

  it('ciphertext and nonce are hex strings', () => {
    const { ciphertext, nonce, tag } = encryptCredential('sk-test', SYNTHETIC_KEY_HEX)
    expect(/^[0-9a-f]+$/.test(ciphertext)).toBe(true)
    expect(/^[0-9a-f]+$/.test(nonce)).toBe(true)
    expect(/^[0-9a-f]+$/.test(tag)).toBe(true)
  })

  it('rejects tampered ciphertext (GCM auth tag fails)', () => {
    const { ciphertext, nonce, tag } = encryptCredential('sk-secret', SYNTHETIC_KEY_HEX)
    const tampered = ciphertext.slice(0, -2) + 'ff'
    expect(() => decryptCredential(tampered, nonce, tag, SYNTHETIC_KEY_HEX)).toThrow()
  })

  it('rejects tampered tag', () => {
    const { ciphertext, nonce, tag } = encryptCredential('sk-secret', SYNTHETIC_KEY_HEX)
    const badTag = tag.slice(0, -2) + 'ff'
    expect(() => decryptCredential(ciphertext, nonce, badTag, SYNTHETIC_KEY_HEX)).toThrow()
  })

  it('rejects wrong key', () => {
    const { ciphertext, nonce, tag } = encryptCredential('sk-secret', SYNTHETIC_KEY_HEX)
    const wrongKey = 'b'.repeat(64)
    expect(() => decryptCredential(ciphertext, nonce, tag, wrongKey)).toThrow()
  })
})

describe('encryption key validation', () => {
  it('requires exactly 32 bytes (64 hex chars)', () => {
    expect(ENCRYPTION_KEY_LENGTH_BYTES).toBe(32)
  })

  it('throws on a key that is too short', () => {
    expect(() => encryptCredential('sk-test', 'aa')).toThrow(/32 bytes/i)
  })

  it('throws on a non-hex key string', () => {
    expect(() => encryptCredential('sk-test', 'z'.repeat(64))).toThrow()
  })

  it('throws on empty key', () => {
    expect(() => encryptCredential('sk-test', '')).toThrow()
  })
})

describe('redactKey', () => {
  it('returns null for null/undefined', () => {
    expect(redactKey(null)).toBeNull()
    expect(redactKey(undefined)).toBeNull()
  })

  it('returns "Key saved" for a non-null ciphertext', () => {
    // We only confirm a key is saved — never return anything reversible
    expect(redactKey('some-hex-ciphertext')).toBe('Key saved')
  })
})
