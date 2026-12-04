import { describe, it, expect } from 'vitest'
import { validateQuestionEdit, resolveKeyToOption, resolveOptionToKey } from '@/lib/quiz/question-edit'

const BASE_OPTIONS = ['A. Mitochondria', 'B. Chloroplast', 'C. Nucleus', 'D. Ribosome']
const BASE_CTX = {
  currentOptions: BASE_OPTIONS,
  currentCorrectAnswer: 'B. Chloroplast',
}

describe('validateQuestionEdit', () => {
  // ---- Preserving existing answer when editing another field ----

  it('preserves correct_answer when only question_text changes', () => {
    const result = validateQuestionEdit({ question_text: 'What is the site of photosynthesis in a cell?' }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
  })

  it('preserves correct_answer when only concept changes', () => {
    const result = validateQuestionEdit({ concept: 'cell-organelles' }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
  })

  it('preserves correct_answer when only difficulty changes', () => {
    const result = validateQuestionEdit({ difficulty: 'hard' }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
  })

  it('returns current options when options are not changed', () => {
    const result = validateQuestionEdit({ concept: 'cell-organelles' }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalOptions).toEqual(BASE_OPTIONS)
  })

  // ---- Saving a changed answer ----

  it('accepts a new correct_answer that is one of the current options', () => {
    const result = validateQuestionEdit({ correct_answer: 'A. Mitochondria' }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('A. Mitochondria')
  })

  it('accepts new options + matching correct_answer', () => {
    const newOptions = ['A. Stroma', 'B. Thylakoid', 'C. Grana']
    const result = validateQuestionEdit(
      { options: newOptions, correct_answer: 'B. Thylakoid' },
      BASE_CTX,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Thylakoid')
    expect(result.finalOptions).toEqual(newOptions)
  })

  it('preserves existing answer when new options still contain it', () => {
    // Options updated but the existing correct answer is still present
    const newOptions = ['A. Mitochondria', 'B. Chloroplast', 'C. Vacuole']
    const result = validateQuestionEdit({ options: newOptions }, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
  })

  // ---- Rejecting an answer not in the options ----

  it('rejects correct_answer not in current options', () => {
    const result = validateQuestionEdit({ correct_answer: 'E. Lysosome' }, BASE_CTX)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toMatch(/must be one of the question options/i)
  })

  it('rejects update when new options exclude existing answer and no new answer provided', () => {
    const newOptions = ['A. Stroma', 'B. Thylakoid', 'C. Grana'] // 'B. Chloroplast' gone
    const result = validateQuestionEdit({ options: newOptions }, BASE_CTX)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toMatch(/existing correct answer is not one of the new options/i)
  })

  it('rejects update when new options exclude existing answer and supplied answer also not in options', () => {
    const newOptions = ['A. Stroma', 'B. Thylakoid']
    const result = validateQuestionEdit(
      { options: newOptions, correct_answer: 'C. Grana' }, // not in newOptions
      BASE_CTX,
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toMatch(/must be one of the question options/i)
  })

  it('handles empty patch (no fields) without error', () => {
    const result = validateQuestionEdit({}, BASE_CTX)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
    expect(result.finalOptions).toEqual(BASE_OPTIONS)
  })
})

// ---- resolveKeyToOption: bare key -> full option string ----

describe('resolveKeyToOption', () => {
  const MCQ_OPTIONS = [
    'A. The process by which animals break down food',
    'B. The process by which green plants convert light energy into chemical energy stored in glucose',
    'C. The process by which plants absorb water from the soil',
    'D. The process by which plants release carbon dioxide',
  ]
  const TF_OPTIONS = ['True', 'False']

  it('resolves "B" to the matching full option', () => {
    expect(resolveKeyToOption('B', MCQ_OPTIONS)).toBe(MCQ_OPTIONS[1])
  })

  it('resolves "C" to the matching full option', () => {
    expect(resolveKeyToOption('C', MCQ_OPTIONS)).toBe(MCQ_OPTIONS[2])
  })

  it('resolves "False" in a True/False question', () => {
    expect(resolveKeyToOption('False', TF_OPTIONS)).toBe('False')
  })

  it('resolves "True" in a True/False question', () => {
    expect(resolveKeyToOption('True', TF_OPTIONS)).toBe('True')
  })

  it('returns null when the key has no match', () => {
    expect(resolveKeyToOption('E', MCQ_OPTIONS)).toBeNull()
  })

  it('is case-sensitive (bare key must match the prefix exactly)', () => {
    expect(resolveKeyToOption('b', MCQ_OPTIONS)).toBeNull()
  })
})

// ---- resolveOptionToKey: full option string -> bare key ----

describe('resolveOptionToKey', () => {
  it('extracts prefix before ". "', () => {
    expect(resolveOptionToKey('B. The process by which green plants...')).toBe('B')
  })

  it('returns whole string when no ". " separator', () => {
    expect(resolveOptionToKey('False')).toBe('False')
    expect(resolveOptionToKey('True')).toBe('True')
  })

  it('handles extra whitespace around the prefix', () => {
    expect(resolveOptionToKey('  C. Some option text')).toBe('C')
  })
})

// ---- Round-trip: GET resolves key to option, PATCH converts option back to key ----

describe('key/option round-trip (simulates GET + PATCH flow)', () => {
  const OPTIONS = [
    'A. Carbon dioxide',
    'B. Glucose',
    'C. Oxygen',
    'D. Water',
  ]

  it('resolves stored key "C" to full option, then converts back to "C"', () => {
    const fullOption = resolveKeyToOption('C', OPTIONS)
    expect(fullOption).toBe('C. Oxygen')
    expect(resolveOptionToKey(fullOption!)).toBe('C')
  })

  it('validateQuestionEdit accepts full option as correct_answer after resolution', () => {
    // Simulate: stored key "C" resolved to "C. Oxygen" for the UI
    const resolved = resolveKeyToOption('C', OPTIONS)!
    const result = validateQuestionEdit(
      { concept: 'gas-exchange' }, // only changing concept
      { currentOptions: OPTIONS, currentCorrectAnswer: resolved },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('C. Oxygen')
    // Confirm round-trip key is "C"
    expect(resolveOptionToKey(result.finalCorrectAnswer)).toBe('C')
  })
})

// ---- Missing answer-key regression ----
// When no answer_keys row exists (or the GET query returns null), the UI must
// stay closed. This tests that resolveKeyToOption with a null/empty key never
// produces a valid option string that could fool the caller into opening the form.

describe('missing answer key (regression)', () => {
  const OPTIONS = ['A. Mitochondria', 'B. Chloroplast', 'C. Nucleus']

  it('resolveKeyToOption returns null for an empty string', () => {
    expect(resolveKeyToOption('', OPTIONS)).toBeNull()
  })

  it('resolveKeyToOption returns null for a whitespace-only string', () => {
    expect(resolveKeyToOption('   ', OPTIONS)).toBeNull()
  })

  it('validateQuestionEdit with empty currentCorrectAnswer and no patch answer rejects when answer not in options', () => {
    // Simulates: answer_keys row missing → currentCorrectAnswer resolved to '' → not in options
    const result = validateQuestionEdit(
      { concept: 'cell-organelles' },
      { currentOptions: OPTIONS, currentCorrectAnswer: '' },
    )
    // '' is not in OPTIONS, so changing any other field while answer is '' must be rejected
    expect(result.ok).toBe(false)
  })

  it('validateQuestionEdit with empty currentCorrectAnswer accepts explicit new answer in options', () => {
    // Teacher supplies a correct_answer explicitly when editing a question with no stored key
    const result = validateQuestionEdit(
      { concept: 'cell-organelles', correct_answer: 'B. Chloroplast' },
      { currentOptions: OPTIONS, currentCorrectAnswer: '' },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finalCorrectAnswer).toBe('B. Chloroplast')
  })
})
