import type { ConceptMastery } from '@/types'

/**
 * Aggregates concept mastery across multiple students for a class-level gap view.
 *
 * @param questions - { id, concept }[] from the assessment
 * @param answers - { attempt_id, question_id, is_correct }[] from all student attempts
 * @param attemptToStudent - Map<attempt_id, student_id> (latest attempt per student)
 *
 * @returns {
 *   mastery: ConceptMastery[] sorted by mastery_pct ascending (weakest first),
 *   allWeakStudentIds: string[] unique student IDs who got at least one concept wrong
 * }
 */
export function aggregateClassMastery(
  questions: Array<{ id: string; concept: string }>,
  answers: Array<{ attempt_id: string; question_id: string; is_correct: boolean | null }>,
  attemptToStudent: Map<string, string>
): { mastery: ConceptMastery[]; allWeakStudentIds: string[] } {
  // Build question_id → concept map
  const conceptMap = new Map(questions.map((q) => [q.id, q.concept]))

  // Concept → { correct, total, weakStudentIds }
  const conceptTally = new Map<
    string,
    { correct: number; total: number; weakStudentIds: Set<string> }
  >()

  for (const ans of answers) {
    const concept = conceptMap.get(ans.question_id)
    const studentId = attemptToStudent.get(ans.attempt_id)

    // Skip if concept unknown, is_correct is null, or student unknown
    if (!concept || ans.is_correct === null || !studentId) continue

    const existing = conceptTally.get(concept) ?? {
      correct: 0,
      total: 0,
      weakStudentIds: new Set<string>(),
    }

    existing.total += 1
    if (ans.is_correct) {
      existing.correct += 1
    } else {
      existing.weakStudentIds.add(studentId)
    }

    conceptTally.set(concept, existing)
  }

  // Convert to ConceptMastery array
  const mastery: ConceptMastery[] = Array.from(conceptTally.entries())
    .map(([concept, { correct, total, weakStudentIds }]) => ({
      concept,
      correct,
      total,
      mastery_pct: Math.round((correct / total) * 100),
      sufficient_data: total >= 2,
      weak_student_ids: Array.from(weakStudentIds),
    }))
    .sort((a, b) => a.mastery_pct - b.mastery_pct)

  // Collect all unique student IDs who got at least one concept wrong
  const allWeakStudentIds = Array.from(
    new Set(
      mastery.flatMap(
        (m) => ((m as typeof mastery[0] & { weak_student_ids?: string[] }).weak_student_ids ?? [])
      )
    )
  )

  return { mastery, allWeakStudentIds }
}
