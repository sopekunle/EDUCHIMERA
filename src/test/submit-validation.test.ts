import { describe, it, expect } from 'vitest'
import { validateSubmittedAnswers } from '@/lib/quiz/grading'

const canonical = ['q1', 'q2', 'q3', 'q4', 'q5']

const makeAnswers = (ids: string[]) =>
  ids.map((id) => ({ question_id: id, selected_answer: 'A' }))

describe('validateSubmittedAnswers', () => {
  it('accepts an exact matching answer set', () => {
    const result = validateSubmittedAnswers(makeAnswers(canonical), canonical)
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.questionIds).toEqual(canonical)
    }
  })

  it('rejects duplicate question IDs', () => {
    const dups = ['q1', 'q1', 'q2', 'q3', 'q4']
    const result = validateSubmittedAnswers(makeAnswers(dups), canonical)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.reason).toBe('duplicate_ids')
  })

  it('rejects a question ID from a different assessment', () => {
    const foreign = ['q1', 'q2', 'q3', 'q4', 'foreign-uuid']
    const result = validateSubmittedAnswers(makeAnswers(foreign), canonical)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.reason).toBe('foreign_question_ids')
  })

  it('rejects an incomplete answer set (missing questions)', () => {
    const incomplete = ['q1', 'q2', 'q3']
    const result = validateSubmittedAnswers(makeAnswers(incomplete), canonical)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.reason).toBe('incomplete_answer_set')
  })

  it('rejects an over-complete answer set (extra questions)', () => {
    const extra = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']
    // q6 is foreign, so foreign_question_ids fires first
    const result = validateSubmittedAnswers(makeAnswers(extra), canonical)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.reason).toBe('foreign_question_ids')
  })

  it('rejects an empty answer set against a non-empty canonical', () => {
    const result = validateSubmittedAnswers([], canonical)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.reason).toBe('incomplete_answer_set')
  })

  it('accepts an empty answer set against an empty canonical', () => {
    const result = validateSubmittedAnswers([], [])
    expect(result.valid).toBe(true)
  })
})
