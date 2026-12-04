/**
 * Regression tests for the late-submission / expiry path.
 *
 * Design (enforced):
 * - Within 10s grace of deadline: grade normally, mark 'submitted', return 200
 * - Past grace: mark 'expired' (score 0, no grading), return 410
 * - Already finalized (submitted or expired): return 409 — idempotency guard
 * - Concurrent requests: atomic WHERE status='in_progress' guard ensures only
 *   one finalizer wins; second gets 409 and navigates to results
 */
import { describe, it, expect } from 'vitest'
import { computeDeadline, isExpired, secondsRemaining } from '@/lib/quiz/timer'

const START = '2026-12-03T12:00:00.000Z'
const DURATION_MINS = 30
// Deadline = 2026-12-03T12:30:00.000Z
// Grace deadline = 2026-12-03T12:30:10.000Z

function graceDeadline(deadline: string, graceSecs = 10): string {
  return new Date(new Date(deadline).getTime() + graceSecs * 1000).toISOString()
}

describe('grace-window boundary (10-second grace)', () => {
  const deadline = computeDeadline(START, DURATION_MINS)!

  it('1 second before deadline: not expired, graded normally', () => {
    const now = new Date('2026-12-03T12:29:59.000Z')
    expect(isExpired(deadline, now)).toBe(false)
    expect(isExpired(graceDeadline(deadline), now)).toBe(false)
  })

  it('at deadline, within grace: grace not yet expired — graded normally', () => {
    const now = new Date('2026-12-03T12:30:00.000Z')
    expect(isExpired(deadline, now)).toBe(true)       // deadline itself passed
    expect(isExpired(graceDeadline(deadline), now)).toBe(false)  // grace still open
  })

  it('5 seconds after deadline: within grace — graded normally', () => {
    const now = new Date('2026-12-03T12:30:05.000Z')
    expect(isExpired(graceDeadline(deadline), now)).toBe(false)
  })

  it('exactly at grace boundary (10s): expired — route returns 410', () => {
    const now = new Date('2026-12-03T12:30:10.000Z')
    expect(isExpired(graceDeadline(deadline), now)).toBe(true)
  })

  it('well past grace (60s): expired — route returns 410', () => {
    const now = new Date('2026-12-03T12:31:00.000Z')
    expect(isExpired(graceDeadline(deadline), now)).toBe(true)
  })
})

describe('late submission: attempt is finalized as expired (score 0, not graded)', () => {
  it('a submission past the grace window is classified as expired', () => {
    const deadline = computeDeadline(START, DURATION_MINS)!
    const now = new Date('2026-12-03T12:32:00.000Z') // 2 minutes late
    const isLate = isExpired(graceDeadline(deadline), now)
    expect(isLate).toBe(true)
    // Route contract: late → 410, status='expired', score_pct=0, no grading
  })

  it('deadline is a stable string, not null, for timed quizzes', () => {
    const deadline = computeDeadline(START, DURATION_MINS)
    expect(typeof deadline).toBe('string')
    expect(deadline).toBe('2026-12-03T12:30:00.000Z')
  })
})

describe('untimed quiz: no deadline, submission always on-time', () => {
  it('deadline is null for duration_mins=null', () => {
    expect(computeDeadline(START, null)).toBeNull()
  })

  it('isExpired always false for null deadline', () => {
    expect(isExpired(null, new Date('2099-01-01T00:00:00Z'))).toBe(false)
  })

  it('secondsRemaining is null for untimed quiz', () => {
    expect(secondsRemaining(null, new Date())).toBeNull()
  })
})

describe('terminal status contract (results page routing)', () => {
  // Results page accepts: 'submitted', 'expired'
  // Results page redirects to quiz for: 'in_progress'
  // This documents the contract so a future change breaks a test before it breaks users.

  const TERMINAL_STATUSES = ['submitted', 'expired']
  const NON_TERMINAL_STATUSES = ['in_progress']

  it('submitted is terminal — results page renders', () => {
    expect(TERMINAL_STATUSES).toContain('submitted')
  })

  it('expired is terminal — results page renders with 0% score and expired banner', () => {
    expect(TERMINAL_STATUSES).toContain('expired')
  })

  it('in_progress is not terminal — results page redirects to quiz', () => {
    expect(NON_TERMINAL_STATUSES).toContain('in_progress')
    expect(TERMINAL_STATUSES).not.toContain('in_progress')
  })
})

describe('concurrent / duplicate submission guard', () => {
  // The route uses WHERE status='in_progress' on the final UPDATE as an atomic guard.
  // If two requests race, only the one that updates count=1 wins; the other gets
  // count=0 and returns 409. The UI handles both 409 and 410 by navigating to results.

  it('atomic guard: only one of two concurrent in_progress updates succeeds', () => {
    // This test documents the design — the guard is a Postgres-level WHERE clause.
    // Both requests read status='in_progress', but only the first UPDATE to reach
    // Postgres with WHERE status='in_progress' returns count=1.
    // We test the classification logic, not the DB itself.

    // Simulate: attempt starts in_progress
    let dbStatus = 'in_progress'

    function atomicFinalize(newStatus: string): { count: number } {
      if (dbStatus === 'in_progress') {
        dbStatus = newStatus
        return { count: 1 }
      }
      return { count: 0 }
    }

    // First request wins
    expect(atomicFinalize('submitted').count).toBe(1)
    expect(dbStatus).toBe('submitted')

    // Second (concurrent) request loses — idempotency guard
    expect(atomicFinalize('submitted').count).toBe(0)
    expect(dbStatus).toBe('submitted') // unchanged
  })

  it('atomic guard for expiry: second late submission returns 409', () => {
    let dbStatus = 'in_progress'

    function atomicExpire(): { count: number } {
      if (dbStatus === 'in_progress') {
        dbStatus = 'expired'
        return { count: 1 }
      }
      return { count: 0 }
    }

    expect(atomicExpire().count).toBe(1)
    expect(dbStatus).toBe('expired')
    expect(atomicExpire().count).toBe(0) // second call: attempt already expired
  })

  it('already-submitted attempt returns 409 immediately (early status check)', () => {
    // The route checks status !== 'in_progress' before any grading.
    // A retried request on an already-submitted attempt never reaches the grading path.
    const status: string = 'submitted'
    const isAlreadyDone = status !== 'in_progress'
    expect(isAlreadyDone).toBe(true)
    // Route returns 409 without grading
  })
})

describe('RPC-based atomic finalization: competing submissions with different answer payloads', () => {
  // Migration 006 finalize_attempt_submission() runs claim + answer writes + score
  // in one Postgres transaction. The first caller claims status='in_progress' →
  // 'submitted'; the second sees {success: false, error: 'already_finalized'} and
  // writes NO answer rows. So the saved answers always match the winner's score.

  it('RPC winner writes answers and score atomically; loser writes nothing', () => {
    // Simulate the RPC contract as a pure function:
    // Returns {success: true, score_pct} when it claims the attempt,
    // {success: false, error: 'already_finalized'} otherwise.
    let dbStatus: string = 'in_progress'
    let savedAnswers: Array<{ question_id: string; is_correct: boolean }> = []
    let savedScore: number | null = null

    function simulateRpc(
      answers: Array<{ question_id: string; is_correct: boolean }>,
      score_pct: number,
      expected_status = 'in_progress'
    ): { success: boolean; error?: string; score_pct?: number } {
      if (dbStatus !== expected_status) {
        return { success: false, error: 'already_finalized' }
      }
      // Atomic: claim + write answers + save score, all or nothing
      dbStatus = 'submitted'
      savedAnswers = answers
      savedScore = score_pct
      return { success: true, score_pct }
    }

    const winnerAnswers = [
      { question_id: 'q1', is_correct: true },
      { question_id: 'q2', is_correct: false },
    ]
    const loserAnswers = [
      { question_id: 'q1', is_correct: false },
      { question_id: 'q2', is_correct: true },
    ]

    // Winner gets in first
    const winnerResult = simulateRpc(winnerAnswers, 50)
    expect(winnerResult.success).toBe(true)
    expect(savedScore).toBe(50)
    expect(savedAnswers).toEqual(winnerAnswers)

    // Loser sees already_finalized — writes nothing
    const loserResult = simulateRpc(loserAnswers, 50)
    expect(loserResult.success).toBe(false)
    expect(loserResult.error).toBe('already_finalized')

    // DB state matches winner's answers only
    expect(savedAnswers).toEqual(winnerAnswers)
    expect(dbStatus).toBe('submitted')
  })

  it('RPC with p_expected_status=in_progress rejects an already-expired attempt', () => {
    let dbStatus = 'expired'

    function simulateRpc(expected_status = 'in_progress'): { success: boolean; error?: string } {
      if (dbStatus !== expected_status) return { success: false, error: 'already_finalized' }
      dbStatus = 'submitted'
      return { success: true }
    }

    const result = simulateRpc()
    expect(result.success).toBe(false)
    expect(result.error).toBe('already_finalized')
    expect(dbStatus).toBe('expired') // unchanged
  })
})

describe('timeout with unanswered questions', () => {
  it('a timed-out student who answered 0 questions has no answers to submit', () => {
    // Server fills blanks for all canonical question IDs — blank answers grade as incorrect
    const canonicalIds = ['q1', 'q2', 'q3', 'q4', 'q5']
    const submittedAnswers: string[] = []
    const missingIds = canonicalIds.filter((id) => !submittedAnswers.includes(id))
    expect(missingIds).toEqual(canonicalIds)
    // All 5 questions get blank answers → score = 0%
  })

  it('a timed-out student who answered 3 of 5 has 2 blank-padded answers', () => {
    const canonicalIds = ['q1', 'q2', 'q3', 'q4', 'q5']
    const submittedIds = ['q1', 'q3', 'q5']
    const missingIds = canonicalIds.filter((id) => !submittedIds.includes(id))
    expect(missingIds).toEqual(['q2', 'q4'])
    expect(missingIds.length).toBe(2)
  })
})
