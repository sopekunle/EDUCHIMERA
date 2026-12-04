/**
 * Route-handler tests for POST /api/quiz/submit — snapshot-based grading
 *
 * Tests verify:
 *   1. Submit grades against attempt snapshot (attempt_questions), not current questions
 *   2. Submitted question IDs not in snapshot → 422 Invalid answers
 *   3. Missing snapshot questions padded with blanks from snapshot list
 *   4. Attempt with no snapshot → 500 (not silently graded with empty canonical set)
 */

import { vi, describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const ATTEMPT_ID = 'a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0'
const STUDENT_ID = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1'
const ASMT_ID    = 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2'

// question IDs that the snapshot contains (the "old" version)
const SNAPSHOT_Q1 = 'd3d3d3d3-d3d3-4d3d-8d3d-d3d3d3d3d3d3'
const SNAPSHOT_Q2 = 'e4e4e4e4-e4e4-4e4e-8e4e-e4e4e4e4e4e4'
const SNAPSHOT_Q3 = 'f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5'

// A question ID that exists in the assessment but NOT in this attempt's snapshot
// (simulates a question added in a later PDF replacement)
const NEW_Q_ID   = '10101010-1010-4101-8101-101010101010'

const mockGetUser    = vi.fn()
const mockFromClient = vi.fn()   // authenticated client .from()
const mockFromService = vi.fn()  // service client .from()
const mockRpc        = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: mockGetUser },
    from: mockFromClient,
  }),
  createServiceClient: () => ({
    from: mockFromService,
    rpc: mockRpc,
  }),
}))

vi.mock('@/lib/quiz/grading', () => ({
  gradeAttempt: vi.fn(
    (
      answers: { question_id: string; selected_answer: string }[],
      keys: { question_id: string; correct_answer: string }[],
    ) => {
      const keyMap = new Map(keys.map((k) => [k.question_id, k.correct_answer]))
      const per_question = answers.map((a) => ({
        question_id: a.question_id,
        is_correct: keyMap.get(a.question_id) === a.selected_answer,
      }))
      const correct_count = per_question.filter((pq) => pq.is_correct).length
      return {
        score_pct: answers.length ? (correct_count / answers.length) * 100 : 0,
        correct_count,
        total_count: answers.length,
        per_question,
      }
    },
  ),
  validateSubmittedAnswers: vi.fn(
    (
      answers: { question_id: string }[],
      canonicalIds: string[],
    ) => ({
      valid: answers.every((a) => canonicalIds.includes(a.question_id)),
      questionIds: answers.map((a) => a.question_id),
    }),
  ),
}))

vi.mock('@/lib/quiz/timer', () => ({
  computeDeadline: vi.fn(() => null),
  isExpired:       vi.fn(() => false),
}))

import { POST } from '@/app/api/quiz/submit/route'

/** Shared attempt row returned from the authenticated client */
const ATTEMPT_ROW = {
  id:            ATTEMPT_ID,
  student_id:    STUDENT_ID,
  status:        'in_progress',
  assessment_id: ASMT_ID,
  started_at:    new Date().toISOString(),
}

/** Snapshot rows for the happy-path: 3 questions */
const FULL_SNAPSHOT = [
  { question_id: SNAPSHOT_Q1 },
  { question_id: SNAPSHOT_Q2 },
  { question_id: SNAPSHOT_Q3 },
]

/** Answer keys for the happy-path */
const ANSWER_KEYS = [
  { question_id: SNAPSHOT_Q1, correct_answer: 'A' },
  { question_id: SNAPSHOT_Q2, correct_answer: 'B' },
  { question_id: SNAPSHOT_Q3, correct_answer: 'C' },
]

function makeRequest(answers: { question_id: string; selected_answer: string }[]) {
  return new NextRequest('http://localhost/api/quiz/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attempt_id: ATTEMPT_ID, answers }),
  })
}

/** Build the authenticated client .from() mock (attempts + assessments) */
function buildClientFrom({
  attemptRow = ATTEMPT_ROW,
}: { attemptRow?: typeof ATTEMPT_ROW | null } = {}) {
  return (table: string) => {
    if (table === 'attempts') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve(
                attemptRow
                  ? { data: attemptRow, error: null }
                  : { data: null, error: { code: 'PGRST116' } },
              ),
          }),
        }),
      }
    }
    return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) }
  }
}

/** Build the service client .from() mock */
function buildServiceFrom({
  snapshot = FULL_SNAPSHOT,
  keys     = ANSWER_KEYS,
}: {
  snapshot?: { question_id: string }[]
  keys?:     { question_id: string; correct_answer: string }[]
} = {}) {
  return (table: string) => {
    if (table === 'assessments') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: { settings: { duration_mins: null, pass_pct: 50 } },
                error: null,
              }),
          }),
        }),
      }
    }

    if (table === 'attempt_questions') {
      return {
        select: () => ({
          eq: () =>
            Promise.resolve({ data: snapshot, error: null }),
        }),
      }
    }

    if (table === 'answer_keys') {
      return {
        select: () => ({
          in: () =>
            Promise.resolve({ data: keys, error: null }),
        }),
      }
    }

    return {
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    }
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ data: { user: { id: STUDENT_ID } }, error: null })
  mockRpc.mockResolvedValue({ data: { success: true, score_pct: 60 }, error: null })
})

// ---------------------------------------------------------------------------

describe('POST /api/quiz/submit — snapshot-based grading', () => {
  it('happy path: grades against attempt snapshot, returns 200', async () => {
    mockFromClient.mockImplementation(buildClientFrom())
    mockFromService.mockImplementation(buildServiceFrom())

    const answers = [
      { question_id: SNAPSHOT_Q1, selected_answer: 'A' },
      { question_id: SNAPSHOT_Q2, selected_answer: 'Wrong' },
      { question_id: SNAPSHOT_Q3, selected_answer: 'C' },
    ]

    const res = await POST(makeRequest(answers))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.total_count).toBe(3)
    expect(typeof json.score_pct).toBe('number')
    expect(json.error).toBeUndefined()
  })

  it('queries attempt_questions, not questions table', async () => {
    // The service client .from() is called with 'attempt_questions' to get snapshot IDs.
    // It must NOT query questions table with is_current filter.
    mockFromClient.mockImplementation(buildClientFrom())
    mockFromService.mockImplementation(buildServiceFrom())

    const answers = [{ question_id: SNAPSHOT_Q1, selected_answer: 'A' }]
    await POST(makeRequest(answers))

    const serviceCalls = vi.mocked(mockFromService).mock.calls.map((c) => c[0] as string)
    expect(serviceCalls).toContain('attempt_questions')
    expect(serviceCalls).not.toContain('questions')
  })

  it('rejects question ID not in attempt snapshot → 422', async () => {
    // NEW_Q_ID is a real question in the assessment but not in this attempt's snapshot.
    // After replacement, students should not be able to submit for new-version questions.
    mockFromClient.mockImplementation(buildClientFrom())
    mockFromService.mockImplementation(buildServiceFrom())

    const answers = [
      { question_id: SNAPSHOT_Q1, selected_answer: 'A' },
      { question_id: NEW_Q_ID,    selected_answer: 'B' }, // not in snapshot
    ]

    const res = await POST(makeRequest(answers))
    expect(res.status).toBe(422)
    const json = await res.json()
    expect(json.error).toBe('Invalid answers')
  })

  it('pads missing snapshot questions with blanks, counts all 3 in total', async () => {
    // Student submits only q1 and q2; q3 is missing.
    // Route should pad q3 as blank answer, grading still uses all 3 snapshot questions.
    mockFromClient.mockImplementation(buildClientFrom())
    mockFromService.mockImplementation(buildServiceFrom())

    const answers = [
      { question_id: SNAPSHOT_Q1, selected_answer: 'A' },
      { question_id: SNAPSHOT_Q2, selected_answer: 'B' },
      // q3 intentionally omitted
    ]

    const res = await POST(makeRequest(answers))
    expect(res.status).toBe(200)
    const json = await res.json()
    // total_count must be 3 (all snapshot questions), not 2 (only submitted ones)
    expect(json.total_count).toBe(3)
  })

  it('no snapshot → 500, not silently graded with empty list', async () => {
    // If attempt_questions returns empty, the route must refuse to grade.
    // An empty snapshot means the RPC failed mid-way; silently grading would
    // give a 100% score with 0 questions.
    mockFromClient.mockImplementation(buildClientFrom())
    mockFromService.mockImplementation(buildServiceFrom({ snapshot: [] }))

    const answers = [{ question_id: SNAPSHOT_Q1, selected_answer: 'A' }]

    const res = await POST(makeRequest(answers))
    // Empty snapshot: route returns 500 "Attempt has no question snapshot"
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.error).toContain('snapshot')
  })

  it('already-submitted attempt → 409 without re-grading', async () => {
    mockFromClient.mockImplementation(
      buildClientFrom({ attemptRow: { ...ATTEMPT_ROW, status: 'submitted' } }),
    )
    mockFromService.mockImplementation(buildServiceFrom())

    const answers = [{ question_id: SNAPSHOT_Q1, selected_answer: 'A' }]

    const res = await POST(makeRequest(answers))
    expect(res.status).toBe(409)
  })
})
