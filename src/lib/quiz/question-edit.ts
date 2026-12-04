/**
 * Pure validation logic for question edits.
 * No Supabase dependency — fully unit-testable.
 */

export interface QuestionEditInput {
  question_text?: string
  options?: string[]
  concept?: string
  difficulty?: 'easy' | 'medium' | 'hard'
  correct_answer?: string
}

export interface QuestionEditContext {
  /** Current options stored in DB */
  currentOptions: string[]
  /** Current correct_answer from answer_keys */
  currentCorrectAnswer: string
}

export type QuestionEditValidationResult =
  | { ok: true; finalCorrectAnswer: string; finalOptions: string[] }
  | { ok: false; error: string }

/**
 * Validates a question edit patch and returns the final correct_answer to persist.
 *
 * Rules:
 * - The effective options are the patched options (if provided) or the current options.
 * - The effective correct_answer is the patched value (if provided) or the current value.
 * - The effective correct_answer MUST be one of the effective options.
 * - If options change and the current correct_answer is no longer present, the caller
 *   MUST supply a new correct_answer; otherwise the update is rejected.
 */
export function validateQuestionEdit(
  input: QuestionEditInput,
  ctx: QuestionEditContext,
): QuestionEditValidationResult {
  const finalOptions = input.options ?? ctx.currentOptions
  const finalCorrectAnswer = input.correct_answer ?? ctx.currentCorrectAnswer

  if (!finalOptions.includes(finalCorrectAnswer)) {
    // Options changed and existing answer no longer matches — teacher must pick a new one
    if (input.options !== undefined && input.correct_answer === undefined) {
      return {
        ok: false,
        error:
          'The existing correct answer is not one of the new options. ' +
          'Please select a correct answer from the updated options.',
      }
    }
    // Caller supplied a correct_answer but it still doesn't match the options
    return {
      ok: false,
      error: 'correct_answer must be one of the question options.',
    }
  }

  return { ok: true, finalCorrectAnswer, finalOptions }
}

/**
 * Answer keys in the DB are stored as bare keys (e.g. "B", "C", "True", "False").
 * Options are stored as full strings (e.g. "B. The process by which...").
 *
 * resolveKeyToOption finds the full option string whose leading token matches the bare key.
 * Leading token: everything before the first ". " (period-space), or the whole string if
 * no such separator exists (handles True/False options).
 *
 * Returns null if no match is found.
 */
export function resolveKeyToOption(key: string, options: string[]): string | null {
  const normalised = key.trim()
  for (const opt of options) {
    // Strip prefix "A. ", "B. " etc.
    const dotIdx = opt.indexOf('. ')
    const prefix = dotIdx >= 0 ? opt.slice(0, dotIdx).trim() : opt.trim()
    if (prefix === normalised) return opt
    // Also match full option (e.g. True/False stored verbatim)
    if (opt.trim() === normalised) return opt
  }
  return null
}

/**
 * resolveOptionToKey is the inverse: given a full option string, returns the bare key.
 * Returns the prefix before ". " if present, otherwise the full string.
 */
export function resolveOptionToKey(option: string): string {
  const dotIdx = option.indexOf('. ')
  return dotIdx >= 0 ? option.slice(0, dotIdx).trim() : option.trim()
}
