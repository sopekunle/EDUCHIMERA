/**
 * Pure helper: decides which state to show on the student lesson page
 * Assessment card.
 *
 * Card states:
 *   'submitted'      — student finished; show score + View Results
 *   'expired'        — timer ran out; score is 0, but results page renders.
 *                      Schema: unique(assessment_id, student_id) means the
 *                      attempt row is reused — no retake is possible without
 *                      a schema change. Show score + View Results (not Start Quiz).
 *   'no_questions'   — assessment exists but teacher hasn't generated questions yet
 *   'start'          — ready to begin (no prior attempt row)
 */
export type QuizCardState = 'submitted' | 'expired' | 'no_questions' | 'start'

export interface LessonQuizCardInput {
  /** null means no assessment exists for this lesson */
  assessment: { id: string; questionCount: number } | null
  /** null means the student has no attempt on record */
  attempt: { id: string; status: string; score_pct: number | null } | null
}

/**
 * Returns null when there is no assessment (card is hidden).
 * Returns the state string when the card should be rendered.
 */
export function lessonQuizCardState(
  input: LessonQuizCardInput
): QuizCardState | null {
  const { assessment, attempt } = input
  if (!assessment) return null
  if (attempt?.status === 'submitted') return 'submitted'
  if (attempt?.status === 'expired') return 'expired'
  if (assessment.questionCount === 0) return 'no_questions'
  return 'start'
}
