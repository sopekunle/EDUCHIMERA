import { describe, it, expect } from 'vitest'
import { gradeAttempt, calculateConceptMastery } from '@/lib/quiz/grading'

describe('gradeAttempt', () => {
  const keys = [
    { question_id: 'q1', correct_answer: 'B' },
    { question_id: 'q2', correct_answer: 'C' },
    { question_id: 'q3', correct_answer: 'False' },
    { question_id: 'q4', correct_answer: 'C' },
    { question_id: 'q5', correct_answer: 'C' },
  ]

  it('scores 100% when all answers are correct', () => {
    const answers = keys.map((k) => ({ question_id: k.question_id, selected_answer: k.correct_answer }))
    const result = gradeAttempt(answers, keys)
    expect(result.score_pct).toBe(100)
    expect(result.correct_count).toBe(5)
  })

  it('scores 60% for 3 correct out of 5', () => {
    const answers = [
      { question_id: 'q1', selected_answer: 'B' },   // correct
      { question_id: 'q2', selected_answer: 'A' },   // wrong
      { question_id: 'q3', selected_answer: 'False' }, // correct
      { question_id: 'q4', selected_answer: 'C' },   // correct
      { question_id: 'q5', selected_answer: 'A' },   // wrong
    ]
    const result = gradeAttempt(answers, keys)
    expect(result.score_pct).toBe(60)
    expect(result.correct_count).toBe(3)
  })

  it('scores 0% when all answers are wrong', () => {
    const answers = keys.map((k) => ({ question_id: k.question_id, selected_answer: 'X' }))
    const result = gradeAttempt(answers, keys)
    expect(result.score_pct).toBe(0)
    expect(result.correct_count).toBe(0)
  })

  it('handles empty answers gracefully', () => {
    const result = gradeAttempt([], keys)
    expect(result.score_pct).toBe(0)
    expect(result.total_count).toBe(0)
  })
})

describe('calculateConceptMastery', () => {
  const questions = [
    { id: 'q1', concept: 'photosynthesis' },
    { id: 'q2', concept: 'light-reactions' },
    { id: 'q3', concept: 'photosynthesis' },
    { id: 'q4', concept: 'light-reactions' },
    { id: 'q5', concept: 'chlorophyll' },
  ]

  it('calculates mastery per concept correctly', () => {
    const answers = [
      { question_id: 'q1', is_correct: true },
      { question_id: 'q2', is_correct: false },
      { question_id: 'q3', is_correct: true },
      { question_id: 'q4', is_correct: false },
      { question_id: 'q5', is_correct: true },
    ]
    const result = calculateConceptMastery(answers, questions)
    const photo = result.find((r) => r.concept === 'photosynthesis')
    expect(photo?.mastery_pct).toBe(100)
    expect(photo?.correct).toBe(2)

    const light = result.find((r) => r.concept === 'light-reactions')
    expect(light?.mastery_pct).toBe(0)
  })

  it('flags insufficient_data when fewer than 2 questions', () => {
    const answers = [{ question_id: 'q5', is_correct: true }]
    const result = calculateConceptMastery(answers, questions)
    const chloro = result.find((r) => r.concept === 'chlorophyll')
    expect(chloro?.sufficient_data).toBe(false)
  })

  it('sorts by mastery_pct ascending (weakest first)', () => {
    const answers = [
      { question_id: 'q1', is_correct: true },
      { question_id: 'q2', is_correct: false },
      { question_id: 'q3', is_correct: true },
      { question_id: 'q4', is_correct: false },
    ]
    const result = calculateConceptMastery(answers, questions)
    const pcts = result.map((r) => r.mastery_pct)
    expect(pcts).toEqual([...pcts].sort((a, b) => a - b))
  })
})
