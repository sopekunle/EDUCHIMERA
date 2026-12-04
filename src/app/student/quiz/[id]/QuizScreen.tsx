'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, CheckCircle2, Loader2, Clock } from 'lucide-react'
import type { Question, AssessmentSettings } from '@/types'
import { computeDeadline, secondsRemaining, formatCountdown } from '@/lib/quiz/timer'

interface Props {
  assessmentId: string
  attemptId: string
  lessonTitle: string
  questions: Pick<Question, 'id' | 'type' | 'question_text' | 'options' | 'concept' | 'order_index'>[]
  settings: AssessmentSettings
  /** ISO-8601 timestamp from the server — the authoritative start time for this attempt. */
  startedAt: string
}

export function QuizScreen({ attemptId, lessonTitle, questions, settings, startedAt }: Props) {
  const router = useRouter()
  const [current, setCurrent] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [timeLeft, setTimeLeft] = useState<number | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const submitCalledRef = useRef(false)

  const q = questions[current]
  const totalQ = questions.length
  const answered = Object.keys(answers).length
  const allAnswered = answered === totalQ

  const deadline = computeDeadline(startedAt, settings.duration_mins)

  // --- Submit (shared by manual submit + timer expiry) ----
  const doSubmit = useCallback(async (currentAnswers: Record<string, string>) => {
    if (submitCalledRef.current) return
    submitCalledRef.current = true
    setSubmitting(true)
    setError(null)

    const payload = {
      attempt_id: attemptId,
      // Send only the answers recorded so far; blanks for the rest are filled server-side
      answers: Object.entries(currentAnswers).map(([question_id, selected_answer]) => ({
        question_id,
        selected_answer,
      })),
    }

    const res = await fetch('/api/quiz/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      // 409: already finalized by a concurrent/retry request — navigate to results
      // 410: time expired, attempt marked 'expired' — navigate to results
      if (res.status === 409 || res.status === 410) {
        router.push(`/student/results/${attemptId}`)
        return
      }
      setError(json.error ?? 'Submission failed. Please try again.')
      setSubmitting(false)
      submitCalledRef.current = false
      return
    }

    router.push(`/student/results/${attemptId}`)
  }, [attemptId, router])

  // --- Countdown timer ----
  useEffect(() => {
    if (!deadline) return

    function tick() {
      const secs = secondsRemaining(deadline)
      setTimeLeft(secs)

      if (secs === 0) {
        setTimedOut(true)
      }
    }

    tick() // immediate update
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [deadline])

  // --- Auto-submit on timeout ----
  // Use a separate effect so it can read the latest answers via a ref
  const answersRef = useRef(answers)
  useEffect(() => { answersRef.current = answers }, [answers])

  useEffect(() => {
    if (!timedOut) return
    doSubmit(answersRef.current)
  }, [timedOut, doSubmit])

  function selectAnswer(questionId: string, answer: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }))
  }

  async function handleSubmit() {
    if (!allAnswered) {
      const unanswered = questions.filter((q) => !answers[q.id]).length
      setError(`${unanswered} question${unanswered !== 1 ? 's' : ''} unanswered. Answer all to submit, or wait for the timer.`)
      return
    }
    await doSubmit(answers)
  }

  // MCQ option labels (letter prefix)
  function getOptionLetter(opt: string) {
    return opt.split('.')[0]?.trim() ?? opt
  }

  const progressPct = ((current + 1) / totalQ) * 100

  // Countdown colour: amber under 60 s, red under 30 s
  const countdownColour =
    timeLeft === null ? ''
    : timeLeft <= 30 ? 'text-red-400'
    : timeLeft <= 60 ? 'text-amber-400'
    : 'text-slate-400'

  return (
    <div className="min-h-screen bg-navy-900 flex flex-col">
      {/* Quiz header */}
      <div className="bg-navy-800 border-b border-slate-800 px-4 sm:px-6 py-3 sm:py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wide mb-0.5">Quiz</div>
            <div className="font-semibold text-slate-100 text-sm truncate max-w-xs">{lessonTitle}</div>
          </div>
          <div className="flex items-center gap-4">
            {/* Countdown — only shown for timed quizzes */}
            {deadline && timeLeft !== null && (
              <div className={`flex items-center gap-1.5 text-sm font-mono font-semibold ${countdownColour}`}>
                <Clock className="w-4 h-4" />
                {timedOut ? 'Time up' : formatCountdown(timeLeft)}
              </div>
            )}
            <div className="text-sm text-slate-400">
              {answered}/{totalQ} answered
            </div>
          </div>
        </div>
        {/* Progress bar */}
        <div className="max-w-2xl mx-auto mt-3">
          <div className="h-1.5 bg-navy-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Timed-out overlay */}
      {timedOut && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-6 py-3">
          <p className="text-amber-300 text-sm text-center max-w-2xl mx-auto">
            Time is up. Submitting your answers now…
          </p>
        </div>
      )}

      {/* Question area */}
      <div className="flex-1 flex items-start justify-center px-4 py-10">
        <div className="w-full max-w-2xl">
          {/* Question counter */}
          <div className="text-xs text-slate-500 mb-3">Question {current + 1} of {totalQ}</div>

          {/* Question */}
          <div className="card mb-6">
            <p className="text-slate-100 font-medium text-base leading-relaxed">{q.question_text}</p>
            <div className="text-xs text-indigo-400 mt-2">{q.concept.replace(/-/g, ' ')}</div>
          </div>

          {/* Options */}
          <div className="space-y-3 mb-8">
            {(q.options as string[]).map((opt, i) => {
              const letter = q.type === 'mcq' ? getOptionLetter(opt) : opt
              const selected = answers[q.id] === letter
              return (
                <button
                  key={i}
                  onClick={() => !timedOut && selectAnswer(q.id, letter)}
                  disabled={timedOut || submitting}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-all ${
                    selected
                      ? 'bg-indigo-500/15 border-indigo-500 text-indigo-200'
                      : 'bg-navy-800 border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-navy-700 disabled:opacity-50 disabled:cursor-not-allowed'
                  }`}
                >
                  <span className={`font-semibold mr-2 ${selected ? 'text-indigo-400' : 'text-slate-500'}`}>
                    {q.type === 'mcq' ? String.fromCharCode(65 + i) + '.' : ''}
                  </span>
                  {q.type === 'mcq' ? opt.replace(/^[A-D]\.\s*/, '') : opt}
                </button>
              )
            })}
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 mb-4">
              {error}
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setCurrent(Math.max(0, current - 1))}
              disabled={current === 0 || timedOut}
              className="btn-ghost flex items-center gap-1 text-sm"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>

            {current < totalQ - 1 ? (
              <button
                onClick={() => setCurrent(current + 1)}
                disabled={timedOut}
                className="btn-primary flex items-center gap-1 text-sm"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={submitting || timedOut}
                className="btn-primary flex items-center gap-2 text-sm bg-teal-600 hover:bg-teal-700"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {submitting ? 'Submitting…' : 'Submit Quiz'}
              </button>
            )}
          </div>

          {/* Question navigator */}
          <div className="mt-8 flex flex-wrap gap-2 justify-center max-h-32 overflow-y-auto">
            {questions.map((qn, i) => (
              <button
                key={qn.id}
                onClick={() => !timedOut && setCurrent(i)}
                disabled={timedOut}
                className={`w-8 h-8 rounded-lg text-xs font-medium border transition-colors ${
                  i === current
                    ? 'bg-indigo-500 border-indigo-400 text-white'
                    : answers[qn.id]
                    ? 'bg-teal-500/20 border-teal-500/40 text-teal-300'
                    : 'bg-navy-800 border-slate-700 text-slate-400 hover:border-slate-600'
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
