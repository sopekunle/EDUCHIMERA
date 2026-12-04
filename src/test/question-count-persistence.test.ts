/**
 * Regression tests for question-count persistence.
 *
 * Issue 1: LessonWorkspace initialized questionCount to 5 unconditionally.
 *   Fix: initialise from assessment.settings.question_count ?? 5.
 *   These tests verify the initialisation logic as a pure function.
 *
 * Issue 2: Regenerating questions on an existing assessment replaced the
 *   whole settings object with hard-coded defaults, clobbering duration_mins,
 *   pass_pct, and release_policy.
 *   Fix: fetch existing settings and merge – only question_count changes.
 *   These tests verify the merge logic as a pure function.
 *
 * Neither test requires React, Supabase, or a live server.
 */

import { describe, it, expect } from 'vitest'
import type { Assessment, AssessmentSettings } from '@/types'

// ---- Helper: mirrors LessonWorkspace's initialisation expression ----------

function initialQuestionCount(assessment: Assessment | null): number {
  return assessment?.settings?.question_count ?? 5
}

// ---- Helper: mirrors the generate route's post-save timer update ----------

type PartialSettings = Partial<AssessmentSettings>

function quizSettingsAfterGeneration(
  existing: PartialSettings | null | undefined,
  savedQuestionCount: number,
): AssessmentSettings {
  const saved = existing ?? {}
  return {
    duration_mins: savedQuestionCount,
    pass_pct: saved.pass_pct ?? 50,
    release_policy: saved.release_policy ?? 'immediate',
    question_count: savedQuestionCount,
  }
}

// ---- Test fixtures --------------------------------------------------------

function makeAssessment(settings: Partial<AssessmentSettings>): Assessment {
  return {
    id:         'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    lesson_id:  'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    created_at: '2026-12-01T00:00:00Z',
    settings: {
      duration_mins:  null,
      pass_pct:       50,
      release_policy: 'immediate',
      question_count: 5,
      ...settings,
    },
  }
}

// ============================================================================
// 1. Workspace initialisation
// ============================================================================

describe('LessonWorkspace: initial question count', () => {
  it('uses 5 when there is no saved assessment', () => {
    expect(initialQuestionCount(null)).toBe(5)
  })

  it('uses 5 when assessment has no settings (defensive)', () => {
    // Simulate a corrupt/missing settings object
    const bare = { ...makeAssessment({}), settings: undefined as unknown as AssessmentSettings }
    expect(initialQuestionCount(bare)).toBe(5)
  })

  it('loads the saved question_count when reopening a lesson', () => {
    expect(initialQuestionCount(makeAssessment({ question_count: 12 }))).toBe(12)
  })

  it('loads 1 (minimum boundary)', () => {
    expect(initialQuestionCount(makeAssessment({ question_count: 1 }))).toBe(1)
  })

  it('loads 50 (maximum boundary)', () => {
    expect(initialQuestionCount(makeAssessment({ question_count: 50 }))).toBe(50)
  })

  it('the default of 5 is used only as a fallback, not unconditionally', () => {
    // Choosing 12, generating, and reopening must show 12 — not 5.
    const after = makeAssessment({ question_count: 12 })
    expect(initialQuestionCount(after)).toBe(12)
    expect(initialQuestionCount(after)).not.toBe(5)
  })
})

// ============================================================================
// 2. Quiz settings after generation (one minute per saved question)
// ============================================================================

describe('generate route: quiz settings after generation', () => {
  it('sets one minute per question actually saved', () => {
    const result = quizSettingsAfterGeneration(
      { duration_mins: 1, pass_pct: 60, release_policy: 'manual', question_count: 5 },
      50,
    )
    expect(result).toEqual({
      duration_mins: 50,
      pass_pct: 60,
      release_policy: 'manual',
      question_count: 50,
    })
  })

  it('does not keep a stale short duration', () => {
    const result = quizSettingsAfterGeneration(
      { duration_mins: 1, pass_pct: 50, release_policy: 'immediate', question_count: 50 },
      12,
    )
    expect(result.duration_mins).toBe(12)
  })

  it('uses the saved count when fewer questions pass verification', () => {
    const result = quizSettingsAfterGeneration(null, 49)
    expect(result.duration_mins).toBe(49)
    expect(result.question_count).toBe(49)
  })

  it('preserves pass_pct when regenerating', () => {
    const result = quizSettingsAfterGeneration({ pass_pct: 75, release_policy: 'immediate' }, 12)
    expect(result.pass_pct).toBe(75)
  })

  it('preserves release_policy when regenerating', () => {
    const result = quizSettingsAfterGeneration({ pass_pct: 50, release_policy: 'manual' }, 12)
    expect(result.release_policy).toBe('manual')
  })

  it('handles null existing settings (new assessment path)', () => {
    const result = quizSettingsAfterGeneration(null, 7)
    expect(result).toEqual({
      duration_mins: 7,
      pass_pct: 50,
      release_policy: 'immediate',
      question_count: 7,
    })
  })
})
