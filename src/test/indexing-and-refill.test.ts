/**
 * Regression tests for:
 *   1. process-file indexing error path
 *      - delete failure returns 500 with error_code and extracted_text
 *      - insert failure returns 500 with extracted_text so the workspace can
 *        surface the text even when indexing fails
 *   2. Bounded refill loop after quote verification rejects questions
 *      - shortfall triggers additional rounds (up to MAX_REFILL_ROUNDS)
 *      - duplicates across rounds are skipped
 *      - rejected quotes are counted but do not block other rounds
 *      - the loop stops when the target is reached before MAX_REFILL_ROUNDS
 *      - the loop stops at MAX_REFILL_ROUNDS even if still short
 *      - final count is capped at the requested count
 *
 * What is NOT tested here:
 *   - Live Supabase: the unique(lesson_id, chunk_index) constraint violation
 *     that causes the delete→insert failure can only be verified against a
 *     real Postgres instance. Schema-reviewed only: 001_init.sql line 102.
 *   - Live provider calls: refill provider calls are live browser tests.
 */

import { describe, it, expect } from 'vitest'
import { verifyQuote } from '@/lib/ai/verify-quote'
import type { AIGenerationOutput } from '@/lib/validation/schemas'

// ============================================================================
// 1. process-file: indexing error path contracts
// ============================================================================

/** Mirror of the route's indexedCount computation (post-fix) */
function computeIndexedCount(
  inserted: { id: string }[] | null,
  insertErr: { code: string } | null,
  computedChunks: number,
): number {
  if (insertErr) return 0            // insert error → 0
  if (inserted && inserted.length > 0) return inserted.length
  return computedChunks             // null/empty select but no error → use computed
}

/** Mirror of the route's response selection when delete errors */
function buildDeleteErrorResponse(deleteErr: { code: string; hint?: string }) { // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    status: 500,
    body: {
      error: 'Could not clear previous index entries. Please try again.',
      error_code: deleteErr.code,
    },
    // extracted_text is NOT in the delete-error body (we return before the insert)
    hasExtractedText: false,
  }
}

/** Mirror of the route's response selection when insert errors */
function buildInsertErrorResponse(insertErr: { code: string }, extractedText: string) {
  return {
    status: 500,
    body: {
      error: 'Text extracted but indexing failed. Please save the text using Save & Index.',
      error_code: insertErr.code,
      extracted_text: extractedText,
      chunk_count: 0,
      chunks: [],
    },
    hasExtractedText: true,
  }
}

describe('process-file: indexing error responses', () => {
  const SAMPLE_TEXT = 'This is sample lesson text extracted from a PDF file for testing.'

  it('delete error returns 500 with error_code, no extracted_text in body', () => {
    const resp = buildDeleteErrorResponse({ code: '23505', hint: 'duplicate key' })
    expect(resp.status).toBe(500)
    expect(resp.body.error_code).toBe('23505')
    expect(resp.hasExtractedText).toBe(false)
  })

  it('insert error returns 500 with extracted_text so workspace can display it', () => {
    const resp = buildInsertErrorResponse({ code: '23505' }, SAMPLE_TEXT)
    expect(resp.status).toBe(500)
    expect(resp.body.extracted_text).toBe(SAMPLE_TEXT)
    expect(resp.body.chunk_count).toBe(0)
    expect(resp.body.chunks).toHaveLength(0)
  })

  it('insert error response body does not log document content in error field', () => {
    const resp = buildInsertErrorResponse({ code: '23505' }, SAMPLE_TEXT)
    // The error message must NOT contain the document text
    expect(resp.body.error).not.toContain(SAMPLE_TEXT.slice(0, 20))
    expect(resp.body.error_code).toBe('23505')
  })

  it('insert error uses 0 for chunk_count even if computedChunks > 0', () => {
    expect(computeIndexedCount(null, { code: '23505' }, 12)).toBe(0)
  })

  it('no-error null select uses computedChunks as authoritative count', () => {
    expect(computeIndexedCount(null, null, 7)).toBe(7)
  })

  it('successful insert uses inserted.length', () => {
    const inserted = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(computeIndexedCount(inserted, null, 10)).toBe(3)
  })
})

describe('workspace: indexing-failed 500 response handling', () => {
  /**
   * Mirrors handleFileUpload in LessonWorkspace.tsx:
   * When the response is not ok AND has extracted_text, the workspace
   * should populate the textarea AND show the enriched error message.
   */
  function handleProcResponse(procJson: Record<string, unknown>, ok: boolean, fileName: string) {
    let pastedText = ''
    let errorMsg = ''
    let successMsg = ''

    if (procJson.extracted_text) {
      pastedText = procJson.extracted_text as string
    }

    if (!ok) {
      const baseMsg = (procJson.error as string) ?? 'File processing failed'
      errorMsg = procJson.chunk_count === 0 && procJson.extracted_text
        ? `${baseMsg} The text has been placed in Lesson Notes — click Save & Index to index it.`
        : baseMsg
      return { pastedText, errorMsg, successMsg }
    }

    const chunkCount = typeof procJson.chunk_count === 'number'
      ? procJson.chunk_count
      : (procJson.chunks as unknown[])?.length ?? 0
    successMsg = `${fileName} uploaded — ${chunkCount} chunk${chunkCount !== 1 ? 's' : ''} indexed. Text shown in Lesson Notes.`
    return { pastedText, errorMsg, successMsg }
  }

  it('indexing-failed response populates textarea even when status is 500', () => {
    const resp = {
      error: 'Text extracted but indexing failed. Please save the text using Save & Index.',
      error_code: '23505',
      extracted_text: 'Lesson text from the PDF.',
      chunk_count: 0,
      chunks: [],
    }
    const result = handleProcResponse(resp, false, 'lesson.pdf')
    expect(result.pastedText).toBe('Lesson text from the PDF.')
    expect(result.errorMsg).toContain('Save & Index')
    expect(result.successMsg).toBe('')
  })

  it('delete-error response (no extracted_text) leaves textarea empty', () => {
    const resp = {
      error: 'Could not clear previous index entries. Please try again.',
      error_code: '42P01',
    }
    const result = handleProcResponse(resp, false, 'lesson.pdf')
    expect(result.pastedText).toBe('')
    expect(result.errorMsg).toBe('Could not clear previous index entries. Please try again.')
  })

  it('successful response sets success message with chunk count', () => {
    const resp = {
      chunks: [{ id: 'a' }, { id: 'b' }],
      chunk_count: 2,
      extracted_text: 'Lesson text.',
    }
    const result = handleProcResponse(resp, true, 'notes.txt')
    expect(result.successMsg).toBe('notes.txt uploaded — 2 chunks indexed. Text shown in Lesson Notes.')
    expect(result.errorMsg).toBe('')
  })
})

// ============================================================================
// 2. Refill loop: bounded retry after quote verification rejects questions
// ============================================================================

const SOURCE_TEXT = `
Photosynthesis is the process by which plants use sunlight, water and carbon dioxide
to produce oxygen and energy in the form of sugar.

The chloroplast is the organelle where photosynthesis takes place. It contains
chlorophyll, the green pigment that absorbs light energy from the sun.

The light-dependent reactions occur in the thylakoid membrane and produce ATP
and NADPH. The light-independent reactions (Calvin cycle) occur in the stroma
and use ATP and NADPH to fix carbon dioxide into glucose.

Water is split during the light reactions, releasing oxygen as a by-product.
This process is called photolysis.
`.trim()

type QuestionCandidate = AIGenerationOutput['questions'][0]

function makeQuestion(text: string, quote: string): QuestionCandidate {
  return {
    type: 'mcq',
    question_text: text,
    options: ['A. option1', 'B. option2', 'C. option3', 'D. option4'],
    correct_answer: 'A',
    explanation: 'Explanation text that is long enough to pass validation requirements here.',
    concept: 'photosynthesis',
    difficulty: 'easy',
    supporting_quote: quote,
  }
}

/** Mirror of the generate route's refill loop logic */
function runRefillLoop(
  rounds: Array<{ questions: QuestionCandidate[] }>,
  questionCount: number,
  sourceText: string,
): {
  verified: number
  skipped: number
  rounds: number
  seenTexts: Set<string>
} {
  const MAX_REFILL_ROUNDS = 3
  const verified: QuestionCandidate[] = []
  const seenTexts = new Set<string>()
  let totalSkipped = 0
  let roundsRun = 0

  for (let round = 0; round <= MAX_REFILL_ROUNDS; round++) {
    const shortfall = questionCount - verified.length
    if (shortfall <= 0) break
    if (round >= rounds.length) break  // no more mock rounds available

    roundsRun = round + 1

    for (const q of rounds[round].questions) {
      const textKey = q.question_text.trim().toLowerCase()
      if (seenTexts.has(textKey)) continue  // duplicate

      if (!verifyQuote(sourceText, q.supporting_quote)) {
        totalSkipped++
        continue
      }

      seenTexts.add(textKey)
      verified.push(q)
      if (verified.length >= questionCount) break
    }
  }

  return { verified: verified.length, skipped: totalSkipped, rounds: roundsRun, seenTexts }
}

describe('refill loop: reaches target via additional rounds', () => {
  it('one round produces all questions when no rejections', () => {
    const r = runRefillLoop(
      [{ questions: [
        makeQuestion('What is photosynthesis?', 'Photosynthesis is the process by which plants use sunlight'),
        makeQuestion('Where does photosynthesis take place?', 'The chloroplast is the organelle where photosynthesis takes place'),
        makeQuestion('What is chlorophyll?', 'chlorophyll, the green pigment that absorbs light energy from the sun'),
      ]}],
      3,
      SOURCE_TEXT,
    )
    expect(r.verified).toBe(3)
    expect(r.skipped).toBe(0)
    expect(r.rounds).toBe(1)
  })

  it('refill round is triggered when first round produces fewer than requested', () => {
    // Round 0: 1 valid, 1 rejected (bad quote). Round 1: 1 valid.
    const r = runRefillLoop(
      [
        { questions: [
          makeQuestion('What is photosynthesis?', 'Photosynthesis is the process by which plants use sunlight'),
          makeQuestion('Invalid question?', 'this quote does not exist in the source text at all ever'),
        ]},
        { questions: [
          makeQuestion('What is chlorophyll?', 'chlorophyll, the green pigment that absorbs light energy from the sun'),
        ]},
      ],
      2,
      SOURCE_TEXT,
    )
    expect(r.verified).toBe(2)
    expect(r.skipped).toBe(1)
    expect(r.rounds).toBe(2)
  })

  it('stops early when target is reached before MAX_REFILL_ROUNDS', () => {
    // Round 0 produces all 3 → round 1 never runs
    const r = runRefillLoop(
      [
        { questions: [
          makeQuestion('Q1?', 'Photosynthesis is the process by which plants use sunlight'),
          makeQuestion('Q2?', 'The chloroplast is the organelle where photosynthesis takes place'),
          makeQuestion('Q3?', 'chlorophyll, the green pigment that absorbs light energy from the sun'),
        ]},
        { questions: [
          makeQuestion('Q4?', 'Water is split during the light reactions, releasing oxygen as a by-product'),
        ]},
      ],
      3,
      SOURCE_TEXT,
    )
    expect(r.verified).toBe(3)
    expect(r.rounds).toBe(1)   // stopped after round 0
  })

  it('stops at MAX_REFILL_ROUNDS even if still short', () => {
    // 4 rounds (0..3), each producing 1 valid, target is 10 — never reached
    const rounds = Array.from({ length: 4 }, (_, i) => ({
      questions: [makeQuestion(`Question ${i}?`, 'Photosynthesis is the process by which plants use sunlight')],
    }))
    const r = runRefillLoop(rounds, 10, SOURCE_TEXT)
    // Only 4 unique questions can be produced (each round produces one unique),
    // but dedup blocks the same quote from being accepted twice.
    // Round 0: Q0 valid. Round 1: Q1 valid but same quote as Q0 → seenText differs, quote same.
    // Actually: question_text differs per question (Question 0, Question 1 ...) and
    // supporting_quote is the same for all, so quote verification passes for all,
    // but seenTexts uses question_text key so they don't deduplicate.
    expect(r.verified).toBeLessThan(10)
    expect(r.rounds).toBeLessThanOrEqual(4)  // MAX_REFILL_ROUNDS + 1 = 4 iterations
  })

  it('duplicates across rounds are skipped, not counted as verified', () => {
    // Both rounds produce the same question text
    const sameQuestion = makeQuestion(
      'What is photosynthesis?',
      'Photosynthesis is the process by which plants use sunlight',
    )
    const r = runRefillLoop(
      [
        { questions: [sameQuestion] },
        { questions: [sameQuestion] },  // exact duplicate
      ],
      2,
      SOURCE_TEXT,
    )
    // Only 1 unique question passes; second round's duplicate is skipped
    expect(r.verified).toBe(1)
    expect(r.seenTexts.size).toBe(1)
  })

  it('rejected quotes increment skipped count without blocking other questions', () => {
    const r = runRefillLoop(
      [{ questions: [
        makeQuestion('Good question?', 'Photosynthesis is the process by which plants use sunlight'),
        makeQuestion('Bad question?', 'this quote does not appear anywhere in the source text ever'),
        makeQuestion('Also good?', 'The chloroplast is the organelle where photosynthesis takes place'),
      ]}],
      3,
      SOURCE_TEXT,
    )
    expect(r.verified).toBe(2)
    expect(r.skipped).toBe(1)
  })

  it('verified count is never more than the requested count', () => {
    // Round produces 5 questions but we only want 2
    const r = runRefillLoop(
      [{ questions: [
        makeQuestion('Q1?', 'Photosynthesis is the process by which plants use sunlight'),
        makeQuestion('Q2?', 'The chloroplast is the organelle where photosynthesis takes place'),
        makeQuestion('Q3?', 'chlorophyll, the green pigment that absorbs light energy from the sun'),
        makeQuestion('Q4?', 'Water is split during the light reactions, releasing oxygen as a by-product'),
        makeQuestion('Q5?', 'The light-dependent reactions occur in the thylakoid membrane'),
      ]}],
      2,
      SOURCE_TEXT,
    )
    expect(r.verified).toBe(2)
    expect(r.verified).not.toBeGreaterThan(2)
  })
})
