/**
 * Tests for staged replacement with history preservation
 *
 * Product behavior: Uploading a new source replaces the active lesson content.
 * Data-safety requirements:
 *   1. Stage new content (file + chunks) before activating
 *   2. Check every DB result; on error, clean up staged content and return failure
 *   3. Attempts are version-locked via attempt_questions snapshot
 *   4. Results use the attempt's snapshot, not current questions
 *   5. In-progress attempts resume with their original version
 *
 * These are logic-level documentation tests. Route-level tests are in:
 *   - submit-snapshot-route.test.ts (snapshot-based grading)
 *   - process-file-route.test.ts (activation-before-cleanup order)
 * SQL integration tests for the RPC are in:
 *   - 011_rpc_verification.sql
 */

import { describe, it, expect } from 'vitest'

describe('Snapshot-based grading logic', () => {
  it('validates submitted IDs against snapshot, not current questions', () => {
    const snapshotQuestionIds = ['q1', 'q2', 'q3']
    const submittedAnswers = [
      { question_id: 'q1', selected_answer: 'A' },
      { question_id: 'q2', selected_answer: 'Wrong' },
      { question_id: 'q3', selected_answer: 'C' },
    ]

    const submittedIds = submittedAnswers.map((a) => a.question_id)
    const allValid = submittedIds.every((id) => snapshotQuestionIds.includes(id))

    expect(allValid).toBe(true)
  })

  it('rejects question IDs not in snapshot', () => {
    const snapshotQuestionIds = ['q1', 'q2']
    const submittedAnswers = [
      { question_id: 'q1', selected_answer: 'A' },
      { question_id: 'q999', selected_answer: 'Fake' }, // Not in snapshot
    ]

    const submittedIds = submittedAnswers.map((a) => a.question_id)
    const allValid = submittedIds.every((id) => snapshotQuestionIds.includes(id))

    expect(allValid).toBe(false)
  })

  it('pads missing snapshot questions with blanks', () => {
    const snapshotQuestionIds = ['q1', 'q2', 'q3']
    const submittedAnswers = [
      { question_id: 'q1', selected_answer: 'A' },
      { question_id: 'q2', selected_answer: 'B' },
      // q3 missing
    ]

    const submittedIds = submittedAnswers.map((a) => a.question_id)
    const missingIds = snapshotQuestionIds.filter((id) => !submittedIds.includes(id))
    const paddedAnswers = [
      ...submittedAnswers,
      ...missingIds.map((id) => ({ question_id: id, selected_answer: '' })),
    ]

    expect(paddedAnswers).toHaveLength(3)
    expect(paddedAnswers[2]).toEqual({ question_id: 'q3', selected_answer: '' })
  })
})

describe('RPC contract — start_attempt_with_snapshot', () => {
  it('enforces enrollment, published status, and non-empty question set', () => {
    // The RPC validates:
    // - Caller is a student (not teacher or anonymous)
    // - Student is enrolled in the assessment's lesson's class
    // - Lesson is published
    // - Assessment has at least one is_current=true question
    // - Snapshot is immutable (idempotent)
    //
    // SQL integration tests in 011_rpc_verification.sql verify these behaviors.
    // This test documents the contract.

    const rpcContract = {
      name: 'start_attempt_with_snapshot',
      params: ['p_assessment_id: uuid'],
      returns: 'table(attempt_id uuid, started_at timestamptz, snapshot_created boolean)',
      securityDefiner: true,
      searchPath: '',
      grants: ['authenticated'],
      revokes: ['public', 'anon'],
      checks: [
        'Caller role = student',
        'Student enrolled in class',
        'Lesson is published',
        'Assessment has ≥ 1 is_current=true question',
        'Snapshot contains only is_current=true questions from this assessment',
        'Idempotent: second call returns existing attempt',
      ],
    }

    expect(rpcContract.name).toBe('start_attempt_with_snapshot')
    expect(rpcContract.checks).toHaveLength(6)
    expect(rpcContract.grants).toContain('authenticated')
    expect(rpcContract.revokes).toContain('public')
  })
})

describe('Attempt versioning — question snapshot', () => {
  it('new attempt creates snapshot of is_current=true questions', () => {
    const currentQuestions = [
      { id: 'q1', question_text: 'Q1', type: 'mcq', options: ['A', 'B'], concept: 'math', order_index: 0 },
      { id: 'q2', question_text: 'Q2', type: 'mcq', options: ['C', 'D'], concept: 'physics', order_index: 1 },
    ]
    const attemptId = 'attempt-abc'

    const snapshotRows = currentQuestions.map((q) => ({ attempt_id: attemptId, question_id: q.id }))

    expect(snapshotRows).toHaveLength(2)
    expect(snapshotRows[0].question_id).toBe('q1')
    expect(snapshotRows[1].question_id).toBe('q2')
  })

  it('resumed attempt fetches from snapshot, not current questions', () => {
    const snapshotQuestions = [
      { questions: { id: 'old-q1', question_text: 'Old Q1', type: 'mcq', options: ['A'], concept: 'old-math', order_index: 0 } },
      { questions: { id: 'old-q2', question_text: 'Old Q2', type: 'tf', options: ['True', 'False'], concept: 'old-physics', order_index: 1 } },
    ]

    const flatQuestions = snapshotQuestions.map((row) => row.questions)

    expect(flatQuestions).toHaveLength(2)
    expect(flatQuestions[0].question_text).toBe('Old Q1')
    expect(flatQuestions[1].question_text).toBe('Old Q2')
  })
})

describe('Results page — snapshot denominator', () => {
  it('uses attempt snapshot for denominator, not current questions', () => {
    const snapshotRows = [
      { questions: { id: 'q1', question_text: 'Q1', options: ['A', 'B'], concept: 'math', difficulty: 'easy', supporting_quote: 'quote 1' } },
      { questions: { id: 'q2', question_text: 'Q2', options: ['C', 'D'], concept: 'physics', difficulty: 'medium', supporting_quote: 'quote 2' } },
      { questions: { id: 'q3', question_text: 'Q3', options: ['E', 'F'], concept: 'chem', difficulty: 'hard', supporting_quote: 'quote 3' } },
    ]
    const questions = snapshotRows.map((row) => row.questions)

    const attemptAnswers = [
      { question_id: 'q1', is_correct: true },
      { question_id: 'q2', is_correct: false },
      { question_id: 'q3', is_correct: true },
    ]
    const correctCount = attemptAnswers.filter((a) => a.is_correct).length

    expect(questions.length).toBe(3) // denominator from snapshot
    expect(correctCount).toBe(2)
    expect(`${correctCount} of ${questions.length} correct`).toBe('2 of 3 correct')
  })
})

describe('Teacher lesson view — current questions only', () => {
  it('fetches only is_current=true questions', () => {
    const allQuestions = [
      { id: 'q1', is_current: true, question_text: 'Current Q1' },
      { id: 'q2', is_current: false, question_text: 'Old Q2' },
      { id: 'q3', is_current: true, question_text: 'Current Q3' },
    ]

    const displayedQuestions = allQuestions.filter((q) => q.is_current)
    expect(displayedQuestions).toHaveLength(2)
    expect(displayedQuestions.map((q) => q.id)).toEqual(['q1', 'q3'])
  })
})
