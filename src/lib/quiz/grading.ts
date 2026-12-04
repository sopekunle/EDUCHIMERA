import type { ConceptMastery } from '@/types'

export interface GradeResult {
  score_pct: number
  correct_count: number
  total_count: number
  per_question: Array<{ question_id: string; is_correct: boolean }>
}

/**
 * Grades a quiz attempt.
 * @param answers - student's submitted answers: { question_id, selected_answer }[]
 * @param answerKeys - correct answers: { question_id, correct_answer }[]
 * Returns score_pct and per-question correctness.
 */
export function gradeAttempt(
  answers: Array<{ question_id: string; selected_answer: string }>,
  answerKeys: Array<{ question_id: string; correct_answer: string }>
): GradeResult {
  const keyMap = new Map(answerKeys.map((k) => [k.question_id, k.correct_answer]))

  const per_question = answers.map(({ question_id, selected_answer }) => {
    const correct = keyMap.get(question_id)
    return {
      question_id,
      is_correct: correct !== undefined && selected_answer === correct,
    }
  })

  const correct_count = per_question.filter((q) => q.is_correct).length
  const total_count = per_question.length
  const score_pct = total_count === 0 ? 0 : Math.round((correct_count / total_count) * 100 * 100) / 100

  return { score_pct, correct_count, total_count, per_question }
}

/**
 * Calculates concept-level mastery from attempt answers.
 * @param attemptAnswers - { question_id, is_correct }[]
 * @param questions - { id, concept }[]
 */
export function calculateConceptMastery(
  attemptAnswers: Array<{ question_id: string; is_correct: boolean | null }>,
  questions: Array<{ id: string; concept: string }>
): ConceptMastery[] {
  const conceptMap = new Map(questions.map((q) => [q.id, q.concept]))

  const tally = new Map<string, { correct: number; total: number }>()

  for (const ans of attemptAnswers) {
    const concept = conceptMap.get(ans.question_id)
    if (!concept || ans.is_correct === null) continue

    const existing = tally.get(concept) ?? { correct: 0, total: 0 }
    tally.set(concept, {
      correct: existing.correct + (ans.is_correct ? 1 : 0),
      total: existing.total + 1,
    })
  }

  return Array.from(tally.entries())
    .map(([concept, { correct, total }]) => ({
      concept,
      correct,
      total,
      mastery_pct: Math.round((correct / total) * 100),
      sufficient_data: total >= 2,
    }))
    .sort((a, b) => a.mastery_pct - b.mastery_pct)
}

export type AnswerInput = { question_id: string; selected_answer: string }

export type ValidationResult =
  | { valid: true; questionIds: string[] }
  | { valid: false; reason: 'duplicate_ids' | 'foreign_question_ids' | 'incomplete_answer_set' }

/**
 * Validates that a submitted answer set exactly matches the canonical question
 * list for an assessment, with no duplicates and no foreign IDs.
 *
 * @param answers    - student-submitted answers
 * @param canonicalIds - question IDs belonging to the assessment (from DB)
 */
export function validateSubmittedAnswers(
  answers: AnswerInput[],
  canonicalIds: string[]
): ValidationResult {
  const submittedIds = answers.map((a) => a.question_id)

  // 1. No duplicates
  if (new Set(submittedIds).size !== submittedIds.length) {
    return { valid: false, reason: 'duplicate_ids' }
  }

  const canonicalSet = new Set(canonicalIds)

  // 2. No foreign IDs (every submitted ID must be in the canonical set)
  if (submittedIds.some((id) => !canonicalSet.has(id))) {
    return { valid: false, reason: 'foreign_question_ids' }
  }

  // 3. Complete submission (every canonical question must have an answer)
  if (submittedIds.length !== canonicalIds.length) {
    return { valid: false, reason: 'incomplete_answer_set' }
  }

  return { valid: true, questionIds: submittedIds }
}
