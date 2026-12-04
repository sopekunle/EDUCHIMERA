/**
 * Pure timer helpers for timed quiz enforcement.
 * No Supabase or browser dependency — fully unit-testable.
 *
 * The deadline is derived from the attempt's server-recorded started_at and
 * the assessment's duration_mins. The browser clock is used only for display;
 * the server re-derives the deadline independently on submission.
 */

/**
 * Returns the ISO-8601 deadline string for an attempt, or null if the quiz
 * is untimed (duration_mins is null/0).
 */
export function computeDeadline(startedAt: string, durationMins: number | null): string | null {
  if (!durationMins) return null
  const deadline = new Date(startedAt)
  deadline.setMinutes(deadline.getMinutes() + durationMins)
  return deadline.toISOString()
}

/**
 * Returns true if the deadline has passed relative to `now`.
 * Always returns false for untimed quizzes (deadline === null).
 */
export function isExpired(deadline: string | null, now: Date = new Date()): boolean {
  if (!deadline) return false
  return now >= new Date(deadline)
}

/**
 * Returns the whole seconds remaining until the deadline, clamped to 0.
 * Returns null for untimed quizzes.
 */
export function secondsRemaining(deadline: string | null, now: Date = new Date()): number | null {
  if (!deadline) return null
  const remaining = Math.floor((new Date(deadline).getTime() - now.getTime()) / 1000)
  return Math.max(0, remaining)
}

/**
 * Formats a seconds count as MM:SS.
 */
export function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
