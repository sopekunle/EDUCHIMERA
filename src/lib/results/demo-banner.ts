/**
 * Demo-banner helpers for the student results page.
 *
 * is_demo belongs to the LESSON, not the attempt. The page cannot determine
 * whether an attempt was pre-seeded or submitted by the signed-in student
 * (the seeded demo attempt's student_id matches the demo account, so
 * attempt.student_id === user.id is true for both cases).
 *
 * Therefore the banner copy is intentionally neutral: it describes lesson
 * content as seeded without making any claim about attempt provenance.
 *
 * Known limitation: distinguishing seeded attempts from real submissions
 * would require a provenance field on the attempts table (a migration).
 * Until that is added, both cases show identical banner output.
 */

/** The banner text shown when a lesson is marked demo. Exported so tests
 *  exercise the same string the page renders. */
export const DEMO_LESSON_BANNER_TEXT =
  'Demo lesson — this lesson uses seeded sample content.'

/** Returns true when the lesson is marked as demo content. */
export function isLessonDemo(lesson: { is_demo: boolean } | null | undefined): boolean {
  return lesson?.is_demo ?? false
}

/** Returns the banner text for a demo lesson, or null when the lesson is not demo. */
export function demoBannerText(isDemo: boolean): string | null {
  return isDemo ? DEMO_LESSON_BANNER_TEXT : null
}
