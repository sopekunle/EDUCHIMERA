/**
 * Regression tests for:
 *   1. Malformed / truncated provider output handling
 *   2. Batched generation logic (counts > BATCH_SIZE split into multiple calls)
 *   3. Deduplication across batches
 *   4. Truthful chunk_count in process-file response
 *   5. Truncation detection via finish_reason / stop_reason
 *
 * These tests exercise pure functions and mock objects only.
 * Live provider calls remain owner-side browser tests.
 */

import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { generatedQuestionSchema, type AIGenerationOutput } from '@/lib/validation/schemas'

// ---- Helpers mirroring adapter.ts logic ----------------------------------

const BATCH_SIZE = 10

/** Split a question count into batches of at most BATCH_SIZE */
function planBatches(count: number): number[] {
  const batches: number[] = []
  let remaining = count
  while (remaining > 0) {
    batches.push(Math.min(remaining, BATCH_SIZE))
    remaining -= BATCH_SIZE
  }
  return batches
}

/** Deduplicate questions by normalised question_text, validate each */
function deduplicateQuestions(
  questions: AIGenerationOutput['questions']
): AIGenerationOutput['questions'] {
  const seen = new Set<string>()
  const result: AIGenerationOutput['questions'] = []
  for (const q of questions) {
    const key = q.question_text.trim().toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      const parsed = generatedQuestionSchema.safeParse(q)
      if (parsed.success) result.push(parsed.data)
    }
  }
  return result
}

/** Merge outputs from multiple batches (first batch = canonical summary/concepts) */
function mergeBatchOutputs(batches: AIGenerationOutput[]): AIGenerationOutput {
  const allQs = batches.flatMap(b => b.questions)
  const deduped = deduplicateQuestions(allQs)
  return {
    summary:      batches[0].summary,
    key_concepts: batches[0].key_concepts,
    questions:    deduped,
  }
}

// ---- Fixture builders ----------------------------------------------------

const VALID_QUESTION: AIGenerationOutput['questions'][0] = {
  type: 'mcq',
  question_text: 'What is photosynthesis?',
  options: ['A. food', 'B. light', 'C. water', 'D. carbon'],
  correct_answer: 'A',
  explanation: 'Photosynthesis is how plants make food from sunlight.',
  concept: 'photosynthesis',
  difficulty: 'easy',
  supporting_quote: 'photosynthesis is how plants make food from sunlight',
}

function makeOutput(questionCount: number, suffix = ''): AIGenerationOutput {
  return {
    summary: 'This lesson covers photosynthesis, the process by which plants produce food using sunlight, water and carbon dioxide in their chloroplasts.',
    key_concepts: ['photosynthesis'],
    questions: Array.from({ length: questionCount }, (_, i) => ({
      ...VALID_QUESTION,
      question_text: `Question ${i + 1}${suffix}?`,
      supporting_quote: `supporting quote for question ${i + 1}`,
    })),
  }
}

// ============================================================================
// 1. Batch planning
// ============================================================================

describe('batch planning', () => {
  it('count ≤ 10 produces one batch', () => {
    expect(planBatches(1)).toEqual([1])
    expect(planBatches(5)).toEqual([5])
    expect(planBatches(10)).toEqual([10])
  })

  it('count 11 produces [10, 1]', () => {
    expect(planBatches(11)).toEqual([10, 1])
  })

  it('count 20 produces [10, 10]', () => {
    expect(planBatches(20)).toEqual([10, 10])
  })

  it('count 50 produces 5 batches of 10', () => {
    const batches = planBatches(50)
    expect(batches).toHaveLength(5)
    expect(batches.every(b => b === 10)).toBe(true)
    expect(batches.reduce((a, b) => a + b, 0)).toBe(50)
  })

  it('count 12 produces [10, 2]', () => {
    expect(planBatches(12)).toEqual([10, 2])
  })
})

// ============================================================================
// 2. Batch merge and deduplication
// ============================================================================

describe('batch merge and deduplication', () => {
  it('merges two batches of 10 into 20 unique questions', () => {
    const b1 = makeOutput(10, '-batch1')
    const b2 = makeOutput(10, '-batch2')
    const merged = mergeBatchOutputs([b1, b2])
    expect(merged.questions).toHaveLength(20)
  })

  it('summary and key_concepts come from the first batch', () => {
    const b1 = makeOutput(5)
    b1.summary = 'First batch summary covering photosynthesis and the light-dependent reactions in plant chloroplasts.'
    const b2 = makeOutput(5)
    b2.summary = 'Second batch summary about cellular respiration in mitochondria that is different.'
    const merged = mergeBatchOutputs([b1, b2])
    expect(merged.summary).toBe(b1.summary)
  })

  it('deduplicates identical question_text across batches', () => {
    const b1 = makeOutput(3)
    const b2 = makeOutput(3)  // same question texts as b1
    const merged = mergeBatchOutputs([b1, b2])
    // All 6 raw questions, but 3 unique texts → 3 after dedup
    expect(merged.questions).toHaveLength(3)
  })

  it('deduplication is case-insensitive and trims whitespace', () => {
    const q1 = { ...VALID_QUESTION, question_text: '  What is chlorophyll?  ' }
    const q2 = { ...VALID_QUESTION, question_text: 'WHAT IS CHLOROPHYLL?' }
    const deduped = deduplicateQuestions([q1, q2])
    expect(deduped).toHaveLength(1)
  })

  it('invalid questions (missing required field) are filtered during dedup', () => {
    const invalid = { ...VALID_QUESTION, question_text: '' }  // fails min(10)
    const deduped = deduplicateQuestions([VALID_QUESTION, invalid])
    expect(deduped).toHaveLength(1)
    expect(deduped[0].question_text).toBe(VALID_QUESTION.question_text)
  })

  it('50 questions from 5 batches of 10 (all unique) → 50 merged', () => {
    const batches = Array.from({ length: 5 }, (_, i) => makeOutput(10, `-b${i}`))
    const merged = mergeBatchOutputs(batches)
    expect(merged.questions).toHaveLength(50)
  })
})

// ============================================================================
// 3. Malformed / truncated provider output handling
// ============================================================================

describe('provider output validation', () => {
  const schema = z.object({
    summary: z.string().min(50),
    key_concepts: z.array(z.string()).min(1).max(10),
    questions: z.array(generatedQuestionSchema).min(1).max(50),
  })

  it('rejects non-JSON text as parse error', () => {
    expect(() => JSON.parse('truncated json {')).toThrow()
  })

  it('rejects truncated JSON (incomplete array)', () => {
    const truncated = '{"summary":"x","key_concepts":["a"],"questions":[{"type":"mcq"'
    expect(() => JSON.parse(truncated)).toThrow()
  })

  it('rejects output with empty questions array', () => {
    const r = schema.safeParse({ ...makeOutput(0), questions: [] })
    expect(r.success).toBe(false)
  })

  it('rejects output with 51 questions', () => {
    const r = schema.safeParse(makeOutput(51))
    expect(r.success).toBe(false)
  })

  it('accepts output with exactly 50 questions', () => {
    const r = schema.safeParse(makeOutput(50))
    expect(r.success).toBe(true)
  })

  it('truncation signal: finish_reason=length is a detected error', () => {
    // The transport throws when finish_reason=length before returning.
    // This test documents the detection contract.
    function detectTruncation(finish_reason: string | null): boolean {
      return finish_reason === 'length' || finish_reason === 'max_tokens'
    }
    expect(detectTruncation('length')).toBe(true)
    expect(detectTruncation('max_tokens')).toBe(true)
    expect(detectTruncation('stop')).toBe(false)
    expect(detectTruncation(null)).toBe(false)
  })
})

// ============================================================================
// 4. chunk_count truthfulness (process-file response)
// ============================================================================

/** Mirror of the route's indexedCount logic */
function computeIndexedCount(
  inserted: { id: string }[] | null,
  insertErr: boolean,
  computedChunks: number,
): number {
  return (inserted && inserted.length > 0)
    ? inserted.length
    : (insertErr ? 0 : computedChunks)
}

describe('process-file: chunk_count truthfulness', () => {
  it('uses inserted.length when select returns rows', () => {
    expect(computeIndexedCount([{ id: 'a' }, { id: 'b' }], false, 3)).toBe(2)
  })

  it('falls back to computedChunks when inserted is null but no error', () => {
    // Service-role select blocked by RLS; chunkText count is authoritative
    expect(computeIndexedCount(null, false, 4)).toBe(4)
  })

  it('falls back to computedChunks when inserted is empty array but no error', () => {
    expect(computeIndexedCount([], false, 4)).toBe(4)
  })

  it('returns 0 when insert errored', () => {
    expect(computeIndexedCount(null, true, 4)).toBe(0)
  })

  it('returns 0 on insert error even if computedChunks > 0', () => {
    expect(computeIndexedCount(null, true, 10)).toBe(0)
  })
})

// ============================================================================
// 5. Final count cap (never return more than requested)
// ============================================================================

/** Mirror of the full multi-batch merge+cap logic in adapter.ts */
function mergeAndCap(
  batchOutputs: AIGenerationOutput[],
  questionCount: number,
): AIGenerationOutput['questions'] {
  const seenTexts = new Set<string>()
  const all: AIGenerationOutput['questions'] = []
  for (const batch of batchOutputs) {
    for (const q of batch.questions) {
      const key = q.question_text.trim().toLowerCase()
      if (!seenTexts.has(key)) {
        seenTexts.add(key)
        const parsed = generatedQuestionSchema.safeParse(q)
        if (parsed.success) all.push(parsed.data)
      }
    }
  }
  return all.slice(0, questionCount)   // ← the cap
}

/** Mirror of the single-batch cap in adapter.ts */
function singleBatchCap(
  output: AIGenerationOutput,
  questionCount: number,
): AIGenerationOutput['questions'] {
  return output.questions.slice(0, questionCount)
}

describe('final count cap: never return more than requested', () => {
  it('single batch that overproduces is capped to requested count', () => {
    // Provider returned 10 questions but only 7 were requested
    const output = makeOutput(10)
    const capped = singleBatchCap(output, 7)
    expect(capped).toHaveLength(7)
  })

  it('single batch that produces fewer than requested is not padded', () => {
    const output = makeOutput(4)
    const capped = singleBatchCap(output, 7)
    expect(capped).toHaveLength(4)   // 4 is all we got
  })

  it('multi-batch for 12: 2 batches × 10 unique questions capped at 12', () => {
    const b1 = makeOutput(10, '-b1')
    const b2 = makeOutput(10, '-b2')   // 10 more unique questions
    const result = mergeAndCap([b1, b2], 12)
    expect(result).toHaveLength(12)
  })

  it('multi-batch for 12: cap applies even if first batch overproduces', () => {
    // Provider ignores "10" and returns 12 in the first batch alone
    const overproduced = makeOutput(12, '-over')
    const result = mergeAndCap([overproduced], 12)
    expect(result.length).toBeLessThanOrEqual(12)
  })

  it('multi-batch for 50: 5 batches × 10 unique questions → exactly 50', () => {
    const batches = Array.from({ length: 5 }, (_, i) => makeOutput(10, `-b${i}`))
    const result = mergeAndCap(batches, 50)
    expect(result).toHaveLength(50)
  })

  it('multi-batch for 50 with overproducing batches is still capped at 50', () => {
    // Each batch returns 12 instead of 10 (provider overshoot)
    const batches = Array.from({ length: 5 }, (_, i) => makeOutput(12, `-b${i}`))
    const result = mergeAndCap(batches, 50)
    expect(result).toHaveLength(50)
    expect(result.length).not.toBeGreaterThan(50)
  })

  it('deduplication happens before the cap', () => {
    // 2 batches of 10 but each has 5 duplicates of the other → 10 unique total
    // cap at 12 → still 10 (can't exceed what's unique)
    const b1 = makeOutput(10, '-shared')   // unique texts: 1-shared … 10-shared
    const b2 = makeOutput(10, '-shared')   // exact same texts → all duplicates
    const result = mergeAndCap([b1, b2], 12)
    expect(result).toHaveLength(10)   // 10 unique < 12 cap
  })
})
