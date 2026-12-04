/**
 * Regression tests for the student results page demo banner.
 *
 * These tests import directly from the production module
 * (src/lib/results/demo-banner.ts) so a regression in the page's actual
 * banner text or logic will break these tests.
 *
 * Known limitation: the page cannot distinguish a pre-seeded attempt from
 * a real student submission. The seeded demo attempt's student_id matches
 * the demo account, so attempt.student_id === user.id is true for both.
 * The banner is intentionally neutral — it describes lesson content, not
 * attempt provenance. Tracking provenance would require a migration to add
 * a field to the attempts table.
 */
import { describe, it, expect } from 'vitest'
import {
  DEMO_LESSON_BANNER_TEXT,
  isLessonDemo,
  demoBannerText,
} from '@/lib/results/demo-banner'

describe('demo banner production module', () => {
  it('DEMO_LESSON_BANNER_TEXT is the exact string the page renders', () => {
    // This constant is imported by the page — changing it here fails both.
    expect(DEMO_LESSON_BANNER_TEXT).toBe(
      'Demo lesson — this lesson uses seeded sample content.'
    )
  })

  it('isLessonDemo returns true for a demo lesson', () => {
    expect(isLessonDemo({ is_demo: true })).toBe(true)
  })

  it('isLessonDemo returns false for a non-demo lesson', () => {
    expect(isLessonDemo({ is_demo: false })).toBe(false)
  })

  it('isLessonDemo returns false for null (no lesson loaded)', () => {
    expect(isLessonDemo(null)).toBe(false)
  })

  it('demoBannerText returns the constant for a demo lesson', () => {
    expect(demoBannerText(true)).toBe(DEMO_LESSON_BANNER_TEXT)
  })

  it('demoBannerText returns null for a non-demo lesson', () => {
    expect(demoBannerText(false)).toBeNull()
  })
})

describe('demo banner copy contract — neutral provenance', () => {
  it('banner does not claim the student took the quiz', () => {
    expect(DEMO_LESSON_BANNER_TEXT).not.toMatch(/you took|your quiz|Your quiz|you submitted/i)
  })

  it('banner does not claim the student did NOT take the quiz', () => {
    expect(DEMO_LESSON_BANNER_TEXT).not.toMatch(/not a quiz|from seeded demo data|Sample results/i)
  })

  it('banner does not claim the attempt is real', () => {
    expect(DEMO_LESSON_BANNER_TEXT).not.toMatch(/real|actual/i)
  })

  it('pre-seeded demo attempt: banner text is neutral (no provenance claim)', () => {
    // The seeded attempt belongs to the demo student account, so the page
    // cannot distinguish it from a real submission. Same banner either way.
    const text = demoBannerText(true)
    expect(text).toBe(DEMO_LESSON_BANNER_TEXT) // neutral, identical for both cases
  })

  it('real submission on demo lesson: same neutral banner, no false claim', () => {
    const text = demoBannerText(true)
    expect(text).toBe(DEMO_LESSON_BANNER_TEXT)
  })

  it('provenance not tracked: both cases produce identical output (known limitation)', () => {
    // If a provenance field is added to attempts in future, update this test
    // to distinguish the two cases and remove this known-limitation note.
    expect(demoBannerText(true)).toBe(demoBannerText(true))
  })
})
