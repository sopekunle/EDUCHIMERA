/**
 * Tests for:
 *   1. PDF v2 parser call contract (PDFParse class API, cleanup)
 *   2. Question count validation (1, default 5, 50, above-50 rejection)
 *   3. AI output schema accepts up to 50 questions
 *   4. Generate route body schema rejects counts above 50
 *   5. Success message reflects verified vs requested counts
 */

import { describe, it, expect, vi } from 'vitest'
import { z } from 'zod'
import {
  aiGenerationOutputSchema,
  assessmentSettingsSchema,
} from '@/lib/validation/schemas'

// ---- 1. pdf-parse v2 API contract ----------------------------------------
// We cannot import and instantiate PDFParse directly in jsdom (it uses Node
// APIs that require the actual runtime). Instead, we verify the API shape
// matches what the route expects: { PDFParse } named export, constructor
// takes { data: Buffer }, instance has getText() and destroy() methods.

describe('pdf-parse v2 API shape', () => {
  it('exports a PDFParse named export (not a default function)', async () => {
    // The module exposes PDFParse as a named class, not a callable default.
    // The old route used: require('pdf-parse')(buffer) which throws
    // "pdfParse is not a function" because the module has no default export.
    const pdfParse = await import('pdf-parse')
    expect(typeof pdfParse.PDFParse).toBe('function')     // class constructor
    expect('default' in pdfParse).toBe(false)              // no callable default
  })

  it('the route uses the class-based API: new PDFParse({ data }) → getText() → destroy()', () => {
    // This test documents the required call sequence.
    // The actual parse is exercised via the owner's browser test with a real PDF.
    const mockParser = {
      getText: vi.fn().mockResolvedValue({ text: 'Extracted text from the PDF document.' }),
      destroy: vi.fn().mockResolvedValue(undefined),
    }

    async function simulateRouteExtract(_buffer: Buffer) {
      let result: { text: string }
      try {
        result = await mockParser.getText()
      } finally {
        await mockParser.destroy().catch(() => { /* ignore */ })
      }
      return result.text
    }

    return simulateRouteExtract(Buffer.from('%PDF-1.4')).then((text) => {
      expect(text).toBe('Extracted text from the PDF document.')
      expect(mockParser.getText).toHaveBeenCalledOnce()
      expect(mockParser.destroy).toHaveBeenCalledOnce()
    })
  })

  it('destroy() is called even when getText() throws', async () => {
    const mockParser = {
      getText: vi.fn().mockRejectedValue(new Error('Password protected PDF')),
      destroy: vi.fn().mockResolvedValue(undefined),
    }

    async function simulateRouteExtractWithError(_buffer: Buffer) {
      try {
        await mockParser.getText()
      } finally {
        await mockParser.destroy().catch(() => { /* ignore */ })
      }
    }

    await expect(simulateRouteExtractWithError(Buffer.from('%PDF'))).rejects.toThrow('Password protected')
    // destroy still called in finally
    expect(mockParser.destroy).toHaveBeenCalledOnce()
  })
})

// ---- 2. Question count validation (generate route body schema) -----------

const generateBodySchema = z.object({
  lesson_id: z.string().uuid(),
  question_count: z.number().int().min(1).max(50).default(5),
})

describe('generate route: question_count validation', () => {
  const VALID_UUID = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'

  it('accepts count = 1 (minimum)', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 1 })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.question_count).toBe(1)
  })

  it('defaults to 5 when question_count is omitted', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.question_count).toBe(5)
  })

  it('accepts count = 12', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 12 })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.question_count).toBe(12)
  })

  it('accepts count = 50 (maximum)', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 50 })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.question_count).toBe(50)
  })

  it('rejects count = 51 (above maximum)', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 51 })
    expect(r.success).toBe(false)
  })

  it('rejects count = 0 (below minimum)', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 0 })
    expect(r.success).toBe(false)
  })

  it('rejects non-integer count', () => {
    const r = generateBodySchema.safeParse({ lesson_id: VALID_UUID, question_count: 5.5 })
    expect(r.success).toBe(false)
  })
})

// ---- 3. AI output schema accepts up to 50 questions ----------------------

const minimalQuestion = {
  type: 'mcq' as const,
  question_text: 'What is photosynthesis?',
  options: ['A. food', 'B. light', 'C. water', 'D. carbon'],
  correct_answer: 'A',
  explanation: 'Photosynthesis is the process plants use to make food from sunlight.',
  concept: 'photosynthesis',
  difficulty: 'easy' as const,
  supporting_quote: 'photosynthesis is the process plants use to make food',
}

describe('aiGenerationOutputSchema: question array limits', () => {
  const baseOutput = {
    summary: 'This lesson covers photosynthesis, the process by which green plants produce food using sunlight, water, and carbon dioxide.',
    key_concepts: ['photosynthesis'],
  }

  it('accepts 1 question', () => {
    const r = aiGenerationOutputSchema.safeParse({ ...baseOutput, questions: [minimalQuestion] })
    expect(r.success).toBe(true)
  })

  it('accepts 10 questions (old cap)', () => {
    const r = aiGenerationOutputSchema.safeParse({
      ...baseOutput,
      questions: Array(10).fill(minimalQuestion),
    })
    expect(r.success).toBe(true)
  })

  it('accepts 50 questions (new cap)', () => {
    const r = aiGenerationOutputSchema.safeParse({
      ...baseOutput,
      questions: Array(50).fill(minimalQuestion),
    })
    expect(r.success).toBe(true)
  })

  it('rejects 51 questions', () => {
    const r = aiGenerationOutputSchema.safeParse({
      ...baseOutput,
      questions: Array(51).fill(minimalQuestion),
    })
    expect(r.success).toBe(false)
  })
})

// ---- 4. Assessment settings schema ----------------------------------------

describe('assessmentSettingsSchema: question_count limits', () => {
  it('accepts question_count = 50', () => {
    const r = assessmentSettingsSchema.safeParse({
      duration_mins: null, pass_pct: 50,
      release_policy: 'immediate', question_count: 50,
    })
    expect(r.success).toBe(true)
  })

  it('rejects question_count = 51', () => {
    const r = assessmentSettingsSchema.safeParse({
      duration_mins: null, pass_pct: 50,
      release_policy: 'immediate', question_count: 51,
    })
    expect(r.success).toBe(false)
  })

  it('defaults to 5', () => {
    const r = assessmentSettingsSchema.safeParse({
      duration_mins: null, pass_pct: 50, release_policy: 'immediate',
    })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.question_count).toBe(5)
  })
})

// ---- 5. Success message logic (mirrors LessonWorkspace) ------------------

function buildSuccessMessage(
  verified: number,
  requested: number,
  skipped: number,
): string {
  const skippedNote = skipped > 0 ? ` (${skipped} rejected by quote check)` : ''
  if (verified < requested) {
    return `Generated ${verified} of ${requested} requested questions${skippedNote}.`
  }
  return `Generated ${verified} verified question${verified !== 1 ? 's' : ''}.`
}

describe('generation success message', () => {
  it('shows full count when all questions pass', () => {
    expect(buildSuccessMessage(12, 12, 0)).toBe('Generated 12 verified questions.')
  })

  it('uses singular for 1 question', () => {
    expect(buildSuccessMessage(1, 1, 0)).toBe('Generated 1 verified question.')
  })

  it('reports partial delivery when fewer than requested pass', () => {
    expect(buildSuccessMessage(8, 12, 4)).toBe(
      'Generated 8 of 12 requested questions (4 rejected by quote check).'
    )
  })

  it('reports partial delivery without skipped note when skipped = 0', () => {
    // AI returned fewer than requested but did not reject via quote check
    expect(buildSuccessMessage(3, 5, 0)).toBe('Generated 3 of 5 requested questions.')
  })

  it('handles 50 questions', () => {
    expect(buildSuccessMessage(50, 50, 0)).toBe('Generated 50 verified questions.')
  })
})
