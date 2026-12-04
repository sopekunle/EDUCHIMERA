/**
 * Tests for lessonQuizCardState() — the pure helper that decides which state
 * the Assessment card shows on the student lesson page.
 *
 * Card states:
 *   null            — no assessment exists; card is hidden
 *   'submitted'     — student finished; show score + View Results + gap link
 *   'expired'       — timer ran out; show score 0 + View Results (no gap link).
 *                     Schema: unique(assessment_id, student_id) in 001_init.sql
 *                     means retake is not possible without a schema change.
 *                     quiz/[id]/page.tsx reuses the existing expired row and its
 *                     original started_at, so the timer fires immediately again
 *                     and the student loops back to results. The card shows
 *                     "View Results" to avoid this confusing loop.
 *   'no_questions'  — assessment exists but teacher has not generated questions yet
 *   'start'         — ready to begin (no prior attempt row at all)
 *
 * Root cause this guards against:
 *   Before this helper, the lesson page showed "Start Quiz" even when
 *   questionCount === 0.  Clicking it navigated to /student/quiz/[id] which
 *   called notFound() (line 48 of quiz/[id]/page.tsx), giving the student a
 *   confusing 404 with no explanation.
 */
import { describe, it, expect } from 'vitest'
import { lessonQuizCardState } from '@/lib/quiz/lesson-quiz-card'

const A = { id: 'a1', questionCount: 5 }
const A_EMPTY = { id: 'a1', questionCount: 0 }
const ATTEMPT_SUBMITTED = { id: 't1', status: 'submitted', score_pct: 80 }
const ATTEMPT_IN_PROGRESS = { id: 't2', status: 'in_progress', score_pct: null }
const ATTEMPT_EXPIRED = { id: 't3', status: 'expired', score_pct: 0 }

describe('lessonQuizCardState — no assessment', () => {
  it('returns null when assessment is null (card hidden)', () => {
    expect(lessonQuizCardState({ assessment: null, attempt: null })).toBeNull()
  })

  it('returns null even if attempt exists (should never happen, but safe)', () => {
    expect(lessonQuizCardState({ assessment: null, attempt: ATTEMPT_SUBMITTED })).toBeNull()
  })
})

describe('lessonQuizCardState — submitted attempt', () => {
  it('returns submitted when attempt.status is submitted', () => {
    expect(lessonQuizCardState({ assessment: A, attempt: ATTEMPT_SUBMITTED })).toBe('submitted')
  })

  it('returns submitted even if questionCount is 0 (questions may have been deleted post-submission)', () => {
    expect(lessonQuizCardState({ assessment: A_EMPTY, attempt: ATTEMPT_SUBMITTED })).toBe('submitted')
  })
})

describe('lessonQuizCardState — expired attempt', () => {
  it('returns expired when attempt.status is expired', () => {
    // unique(assessment_id, student_id) means no new attempt can be created.
    // quiz/[id]/page.tsx reuses the expired row + its original started_at,
    // so the deadline is already past and the timer fires instantly.
    // Show "View Results" rather than "Start Quiz" to avoid that loop.
    expect(lessonQuizCardState({ assessment: A, attempt: ATTEMPT_EXPIRED })).toBe('expired')
  })

  it('returns expired even if questionCount is 0', () => {
    expect(lessonQuizCardState({ assessment: A_EMPTY, attempt: ATTEMPT_EXPIRED })).toBe('expired')
  })
})

describe('lessonQuizCardState — no questions', () => {
  it('returns no_questions when assessment has 0 questions and no attempt', () => {
    expect(lessonQuizCardState({ assessment: A_EMPTY, attempt: null })).toBe('no_questions')
  })

  it('returns no_questions when assessment has 0 questions and attempt is in_progress', () => {
    // in_progress on an empty assessment is an edge case; still show no_questions
    expect(lessonQuizCardState({ assessment: A_EMPTY, attempt: ATTEMPT_IN_PROGRESS })).toBe('no_questions')
  })
})

describe('lessonQuizCardState — start (ready to begin)', () => {
  it('returns start when no prior attempt and questions exist', () => {
    expect(lessonQuizCardState({ assessment: A, attempt: null })).toBe('start')
  })

  it('returns start for an in_progress attempt (resume quiz)', () => {
    expect(lessonQuizCardState({ assessment: A, attempt: ATTEMPT_IN_PROGRESS })).toBe('start')
  })
})
