import { createClient, createServiceClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, XCircle } from 'lucide-react'
import { LearningGapChart } from './LearningGapChart'
import { isLessonDemo, DEMO_LESSON_BANNER_TEXT } from '@/lib/results/demo-banner'

export default async function ResultsPage({
  params, searchParams
}: {
  params: { id: string }
  searchParams: { tab?: string }
}) {
  // Authenticated client for all student-owned data
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  // RLS attempts_student_own: student can only read their own attempts
  const { data: attempt } = await supabase.from('attempts')
    .select('id, student_id, status, score_pct, submitted_at, assessment_id')
    .eq('id', params.id)
    .single()

  if (!attempt) notFound()
  if (attempt.student_id !== user.id) redirect('/student/dashboard')
  // Allow both 'submitted' and 'expired' — expired attempts are graded and displayable.
  // Any other status (in_progress) redirects to the quiz to continue.
  if (attempt.status !== 'submitted' && attempt.status !== 'expired') redirect(`/student/quiz/${attempt.assessment_id}`)

  const isExpiredAttempt = attempt.status === 'expired'

  // RLS assessments_student + questions_student: enrolled student, published lesson
  const { data: assessment } = await supabase.from('assessments')
    .select('id, settings, lessons(id, title, class_id, is_demo)')
    .eq('id', attempt.assessment_id)
    .single()

  type AssessmentSettings = { release_policy?: string; pass_pct?: number }
  const settings = assessment?.settings as AssessmentSettings | null
  const releasePolicy = settings?.release_policy ?? 'immediate'
  const showDetails = releasePolicy === 'immediate'

  type QuestionRow = { id: string; type: string; question_text: string; options: string[]; concept: string; difficulty: string; supporting_quote: string }
  type AnswerRow = { question_id: string; selected_answer: string; is_correct: boolean | null }

  // Fetch the question snapshot this attempt used, not the current questions.
  // This preserves the correct denominator and question text even after replacement.
  const { data: snapshotRows } = await supabase.from('attempt_questions')
    .select('question_id, questions!inner(id, type, question_text, options, concept, difficulty, supporting_quote, order_index)')
    .eq('attempt_id', params.id)
    .order('order_index', { referencedTable: 'questions' })

  // Extract questions from the join result
  type SnapshotRow = { question_id: string; questions: QuestionRow }
  const questions = (snapshotRows as SnapshotRow[] | null)?.map((row) => row.questions) ?? []

  // RLS attempt_answers_student_own: student reads only their own answers
  const { data: answersRaw } = await supabase.from('attempt_answers')
    .select('question_id, selected_answer, is_correct')
    .eq('attempt_id', params.id)
  const attemptAnswers = (answersRaw ?? []) as AnswerRow[]

  // answer_keys: service-role required — restrictive RLS denies any student-authenticated read.
  // We only fetch here after confirming ownership (attempt.student_id === user.id above)
  // and only when release policy allows it.
  type AnswerKeyRow = { question_id: string; correct_answer: string; explanation: string }
  let answerKeys: AnswerKeyRow[] = []
  if (showDetails) {
    const service = createServiceClient()
    const { data: keys } = await service.from('answer_keys')
      .select('question_id, correct_answer, explanation')
      .in('question_id', questions.map((q) => q.id))
    answerKeys = (keys ?? []) as AnswerKeyRow[]
  }

  const keyMap = new Map(answerKeys.map((k) => [k.question_id, k]))
  const answerMap = new Map(attemptAnswers.map((a) => [a.question_id, a]))
  type LessonEmbed = { id: string; title: string; is_demo: boolean }
  const lesson = assessment?.lessons as unknown as LessonEmbed | null
  const isDemo = isLessonDemo(lesson)

  const tab = searchParams.tab ?? 'results'
  const scorePct = Number(attempt.score_pct ?? 0)
  const passed = scorePct >= (settings?.pass_pct ?? 50)

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <Link href={`/student/lessons/${lesson?.id}`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-4">
        ← Back to Lesson
      </Link>

      {/* Demo banner — lesson content is seeded; makes no claim about the attempt */}
      {isDemo && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2">
          🧪 <span>{DEMO_LESSON_BANNER_TEXT}</span>
        </div>
      )}

      {/* Expired banner */}
      {isExpiredAttempt && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 mb-4">
          ⏱ <strong>Time expired.</strong> Your answers were not submitted in time. Score recorded as 0%.
        </div>
      )}

      {/* Score header */}
      <div className="card mb-6 text-center py-8">
        <div className={`text-5xl font-extrabold mb-2 ${passed ? 'text-teal-400' : 'text-red-400'}`}>
          {scorePct}%
        </div>
        <div className={`text-sm font-medium ${passed ? 'text-teal-300' : 'text-red-300'}`}>
          {passed ? '🎉 Passed!' : 'Keep practising'}
        </div>
        <div className="text-slate-500 text-xs mt-1">
          {attemptAnswers.filter((a) => a.is_correct).length} of {questions.length} correct
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-navy-800 rounded-xl p-1 w-fit">
        {[
          { key: 'results', label: 'Results' },
          { key: 'gap', label: 'Learning Gap' },
        ].map(({ key, label }) => (
          <Link
            key={key}
            href={`/student/results/${params.id}?tab=${key}`}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === key ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {tab === 'results' && (
        <div className="space-y-4">
          {!showDetails && (
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm rounded-xl px-4 py-3">
              Your teacher hasn&apos;t released detailed feedback yet.
            </div>
          )}

          {(questions ?? []).map((q, i) => {
            const ans = answerMap.get(q.id)
            const key = keyMap.get(q.id)
            const isCorrect = ans?.is_correct

            return (
              <div key={q.id} className={`card border ${isCorrect ? 'border-teal-500/30' : 'border-red-500/20'}`}>
                <div className="flex items-start gap-2 mb-2">
                  {isCorrect
                    ? <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                    : <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                  <div className="flex-1">
                    <span className="text-xs text-slate-500 mr-2">Q{i + 1}</span>
                    <span className="font-medium text-slate-100 text-sm">{q.question_text}</span>
                  </div>
                </div>

                {showDetails && (
                  <div className="mt-3 space-y-2 pl-6">
                    <div className="text-xs text-slate-400">
                      Your answer: <span className={isCorrect ? 'text-teal-300' : 'text-red-300'}>{ans?.selected_answer ?? '—'}</span>
                      {!isCorrect && key && (
                        <> · Correct: <span className="text-teal-300">{key.correct_answer}</span></>
                      )}
                    </div>
                    {key?.explanation && (
                      <div className="text-xs text-slate-400 bg-navy-900 rounded-lg p-2 leading-relaxed">
                        {key.explanation}
                      </div>
                    )}
                    <div className="text-xs text-indigo-400">{q.concept.replace(/-/g, ' ')}</div>
                    <div className="text-xs text-slate-600 italic border-l-2 border-slate-700 pl-2">
                      &ldquo;{q.supporting_quote}&rdquo;
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {tab === 'gap' && (
        <LearningGapChart assessmentId={attempt.assessment_id} attemptId={params.id} isDemo={isDemo} />
      )}
    </div>
  )
}
