import { describe, it, expect } from 'vitest'
import { aggregateClassMastery } from '@/lib/quiz/class-mastery'

// ── Fixtures ────────────────────────────────────────────────────────────────

const questions = [
  { id: 'q1', concept: 'photosynthesis-definition' },
  { id: 'q2', concept: 'light-reactions' },
  { id: 'q3', concept: 'chlorophyll' },
]

// Two students, two attempts
// s1 → attempt a1 | s2 → attempt a2
const attemptToStudent = new Map([
  ['a1', 's1'],
  ['a2', 's2'],
])

// ── Tests ────────────────────────────────────────────────────────────────────

describe('aggregateClassMastery', () => {
  it('aggregates correct answers across two students', () => {
    const answers = [
      // s1 (a1): correct on q1 and q2, wrong on q3
      { attempt_id: 'a1', question_id: 'q1', is_correct: true },
      { attempt_id: 'a1', question_id: 'q2', is_correct: true },
      { attempt_id: 'a1', question_id: 'q3', is_correct: false },
      // s2 (a2): correct on q1, wrong on q2 and q3
      { attempt_id: 'a2', question_id: 'q1', is_correct: true },
      { attempt_id: 'a2', question_id: 'q2', is_correct: false },
      { attempt_id: 'a2', question_id: 'q3', is_correct: false },
    ]

    const { mastery } = aggregateClassMastery(questions, answers, attemptToStudent)

    // Find each concept
    const defn = mastery.find((m) => m.concept === 'photosynthesis-definition')!
    const light = mastery.find((m) => m.concept === 'light-reactions')!
    const chloro = mastery.find((m) => m.concept === 'chlorophyll')!

    expect(defn.correct).toBe(2)
    expect(defn.total).toBe(2)
    expect(defn.mastery_pct).toBe(100)

    expect(light.correct).toBe(1)
    expect(light.total).toBe(2)
    expect(light.mastery_pct).toBe(50)

    expect(chloro.correct).toBe(0)
    expect(chloro.total).toBe(2)
    expect(chloro.mastery_pct).toBe(0)
  })

  it('sorts by mastery_pct ascending (weakest first)', () => {
    const answers = [
      { attempt_id: 'a1', question_id: 'q1', is_correct: true },
      { attempt_id: 'a1', question_id: 'q2', is_correct: false },
      { attempt_id: 'a2', question_id: 'q1', is_correct: true },
      { attempt_id: 'a2', question_id: 'q2', is_correct: true },
    ]
    const { mastery } = aggregateClassMastery(questions, answers, attemptToStudent)
    // light-reactions: 50%; photosynthesis-definition: 100%
    expect(mastery[0].mastery_pct).toBeLessThanOrEqual(mastery[mastery.length - 1].mastery_pct)
  })

  it('populates weak_student_ids for wrong answers', () => {
    const answers = [
      { attempt_id: 'a1', question_id: 'q1', is_correct: false }, // s1 wrong
      { attempt_id: 'a2', question_id: 'q1', is_correct: true },  // s2 correct
    ]
    const { mastery, allWeakStudentIds } = aggregateClassMastery(questions, answers, attemptToStudent)
    const defn = mastery.find((m) => m.concept === 'photosynthesis-definition')!

    expect(defn.weak_student_ids).toContain('s1')
    expect(defn.weak_student_ids).not.toContain('s2')
    expect(allWeakStudentIds).toContain('s1')
    expect(allWeakStudentIds).not.toContain('s2')
  })

  it('allWeakStudentIds contains no duplicates across concepts', () => {
    const answers = [
      { attempt_id: 'a1', question_id: 'q1', is_correct: false }, // s1 wrong on q1
      { attempt_id: 'a1', question_id: 'q2', is_correct: false }, // s1 wrong on q2
      { attempt_id: 'a2', question_id: 'q1', is_correct: false }, // s2 wrong on q1
    ]
    const { allWeakStudentIds } = aggregateClassMastery(questions, answers, attemptToStudent)
    // s1 is in two weak sets; must appear only once in allWeakStudentIds
    const count = allWeakStudentIds.filter((id) => id === 's1').length
    expect(count).toBe(1)
  })

  it('flags sufficient_data=false when total < 2', () => {
    // Only one student answers
    const singleAttempt = new Map([['a1', 's1']])
    const answers = [
      { attempt_id: 'a1', question_id: 'q1', is_correct: true },
    ]
    const { mastery } = aggregateClassMastery(questions, answers, singleAttempt)
    const defn = mastery.find((m) => m.concept === 'photosynthesis-definition')!
    expect(defn.sufficient_data).toBe(false)
  })

  it('returns empty mastery for no answers', () => {
    const { mastery, allWeakStudentIds } = aggregateClassMastery(questions, [], attemptToStudent)
    expect(mastery).toHaveLength(0)
    expect(allWeakStudentIds).toHaveLength(0)
  })

  it('skips answers with is_correct=null', () => {
    const answers = [
      { attempt_id: 'a1', question_id: 'q1', is_correct: null },
      { attempt_id: 'a2', question_id: 'q1', is_correct: true },
    ]
    const { mastery } = aggregateClassMastery(questions, answers, attemptToStudent)
    const defn = mastery.find((m) => m.concept === 'photosynthesis-definition')!
    // Only s2's answer counts
    expect(defn.total).toBe(1)
    expect(defn.correct).toBe(1)
  })

  it('skips answers whose attempt_id is not in the map', () => {
    const answers = [
      { attempt_id: 'unknown-attempt', question_id: 'q1', is_correct: true },
      { attempt_id: 'a1', question_id: 'q1', is_correct: false },
    ]
    const { mastery } = aggregateClassMastery(questions, answers, attemptToStudent)
    const defn = mastery.find((m) => m.concept === 'photosynthesis-definition')!
    // only the a1 answer (wrong) counts; unknown-attempt is dropped
    expect(defn.total).toBe(1)
    expect(defn.correct).toBe(0)
  })

  it('skips answers for unknown question IDs', () => {
    const answers = [
      { attempt_id: 'a1', question_id: 'unknown-q', is_correct: true },
      { attempt_id: 'a1', question_id: 'q1', is_correct: true },
    ]
    const { mastery } = aggregateClassMastery(questions, answers, attemptToStudent)
    // unknown-q produces no concept entry; only q1 is counted
    expect(mastery).toHaveLength(1)
    expect(mastery[0].concept).toBe('photosynthesis-definition')
  })
})

// ── Route-level security checks (integration-layer, requires Supabase) ────────
//
// These checks cannot be unit-tested without a live Supabase session.
// They are verified manually against the running app:
//
// 1. CLASS OWNERSHIP
//    GET /api/teacher/class-gap?class_id=<other-teacher-class>&assessment_id=<uuid>
//    Expected: 403 { error: 'Forbidden' }
//
// 2. ASSESSMENT-TO-CLASS MISMATCH
//    GET /api/teacher/class-gap?class_id=<class-A>&assessment_id=<assessment-from-class-B>
//    Expected: 403 { error: 'Assessment does not belong to this class' }
//    NOT an empty mastery array — an explicit 403.
//
// 3. NO ENROLLED STUDENTS
//    GET /api/teacher/class-gap?class_id=<empty-class>&assessment_id=<uuid>
//    Expected: 200 { mastery: [], totalStudents: 0 }
//
// 4. STUDENTS ENROLLED BUT NONE SUBMITTED
//    Students enrolled, no attempts with status='submitted'
//    Expected: 200 { mastery: [], totalStudents: 0 }
