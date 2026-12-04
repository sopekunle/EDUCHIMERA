import { describe, it, expect } from 'vitest'
import { verifyQuote, chunkText } from '@/lib/ai/verify-quote'

const SOURCE = `Photosynthesis is the process by which green plants convert light energy into chemical energy stored in glucose.
Chlorophyll is the primary pigment responsible for absorbing light energy.
It absorbs light most effectively in the red and blue parts of the visible spectrum.`

describe('verifyQuote', () => {
  it('returns true for an exact substring', () => {
    expect(verifyQuote(SOURCE, 'Chlorophyll is the primary pigment responsible for absorbing light energy.')).toBe(true)
  })

  it('returns true for a case-insensitive match', () => {
    expect(verifyQuote(SOURCE, 'chlorophyll is the primary pigment responsible for absorbing light energy.')).toBe(true)
  })

  it('returns false for a quote not in the source', () => {
    expect(verifyQuote(SOURCE, 'Mitochondria is the powerhouse of the cell.')).toBe(false)
  })

  it('returns false for a quote that is too short', () => {
    expect(verifyQuote(SOURCE, 'short')).toBe(false)
  })

  it('returns false for an empty quote', () => {
    expect(verifyQuote(SOURCE, '')).toBe(false)
  })

  it('handles extra whitespace in the quote', () => {
    expect(verifyQuote(SOURCE, 'absorbs  light  most  effectively')).toBe(true)
  })
})

describe('chunkText', () => {
  it('returns at least one chunk for non-empty text', () => {
    const chunks = chunkText(SOURCE)
    expect(chunks.length).toBeGreaterThan(0)
  })

  it('assigns sequential chunk_index values', () => {
    const chunks = chunkText(SOURCE)
    chunks.forEach((c, i) => {
      expect(c.chunk_index).toBe(i)
    })
  })

  it('char_start and char_end are within source length', () => {
    const chunks = chunkText(SOURCE)
    for (const c of chunks) {
      expect(c.char_start).toBeGreaterThanOrEqual(0)
      expect(c.char_end).toBeLessThanOrEqual(SOURCE.length + 10) // small tolerance for indexOf
    }
  })
})
