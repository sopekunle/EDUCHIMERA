import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { QuizScreen } from './QuizScreen'
import type { Question, AssessmentSettings } from '@/types'

type LessonEmbed = { id: string; title: string; class_id: string; status: string }

export default async function QuizPage({ params }: { params: { id: string } }) {
  // Authenticated client — all queries run under RLS as the logged-in student
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  // RLS assessments_student: only published lessons the student is enrolled in
  const { data: assessmentRaw } = await supabase.from('assessments')
    .select('id, settings, lessons!inner(id, title, class_id, status)')
    .eq('id', params.id)
    .single()

  if (!assessmentRaw) notFound()
  const lesson = assessmentRaw.lessons as unknown as LessonEmbed
  if (lesson.status !== 'published') redirect('/student/dashboard')

  // Enrollment check — RLS enrollments_student_own already limits to this student
  const { data: enrollment } = await supabase
    .from('enrollments')
    .select('class_id')
    .eq('class_id', lesson.class_id)
    .eq('student_id', user.id)
    .maybeSingle()
  if (!enrollment) redirect('/student/dashboard')

  // RLS attempts_student_own: student sees only their own attempts
  const { data: existingAttempt } = await supabase.from('attempts')
    .select('id, status, started_at')
    .eq('assessment_id', params.id)
    .eq('student_id', user.id)
    .maybeSingle()

  if (existingAttempt?.status === 'submitted') {
    redirect(`/student/results/${existingAttempt.id}`)
  }

  let attemptId = existingAttempt?.id
  let startedAt = existingAttempt?.started_at
  let questionsRaw: unknown[] | null = null

  if (existingAttempt) {
    // Resume: fetch the snapshot of questions this attempt started with,
    // regardless of whether they are still current. This prevents mid-attempt
    // replacement from switching the student to a different quiz.
    const { data: snapshotQuestions, error: snapshotFetchErr } = await supabase.from('attempt_questions')
      .select('question_id, questions!inner(id, type, question_text, options, concept, order_index)')
      .eq('attempt_id', existingAttempt.id)
      .order('order_index', { referencedTable: 'questions' })

    if (snapshotFetchErr) {
      console.error('Quiz page: snapshot fetch failed:', {
        attempt_id: existingAttempt.id,
        error: snapshotFetchErr,
      })
      notFound()
    }

    // Extract questions from the join result
    type SnapshotRow = { question_id: string; questions: Pick<Question, 'id' | 'type' | 'question_text' | 'options' | 'concept' | 'order_index'> }
    questionsRaw = (snapshotQuestions as unknown as SnapshotRow[] | null)?.map((row) => row.questions) ?? null
  } else {
    // Start new attempt and snapshot current questions atomically via RPC.
    // The RPC enforces that the snapshot contains only is_current=true questions
    // from this assessment, and prevents appending to an existing snapshot.
    type RPCResult = { attempt_id: string; started_at: string; snapshot_created: boolean }
    const { data: rpcData, error: rpcErr } = await supabase.rpc('start_attempt_with_snapshot', {
      p_assessment_id: params.id,
    }).single() as { data: RPCResult | null; error: unknown }

    if (rpcErr || !rpcData) {
      console.error('Quiz page: start_attempt_with_snapshot RPC failed:', rpcErr)
      notFound()
    }

    attemptId = rpcData.attempt_id
    startedAt = rpcData.started_at

    // Fetch the snapshot that was just created (or already existed) to show the quiz.
    // This guarantees we serve the same questions the RPC captured.
    const { data: snapshotQuestions, error: snapshotFetchErr } = await supabase.from('attempt_questions')
      .select('question_id, questions!inner(id, type, question_text, options, concept, order_index)')
      .eq('attempt_id', attemptId)
      .order('order_index', { referencedTable: 'questions' })

    if (snapshotFetchErr || !snapshotQuestions?.length) {
      console.error('Quiz page: snapshot fetch after RPC failed:', {
        attempt_id: attemptId,
        error: snapshotFetchErr,
      })
      notFound()
    }

    type SnapshotRow = { question_id: string; questions: Pick<Question, 'id' | 'type' | 'question_text' | 'options' | 'concept' | 'order_index'> }
    questionsRaw = (snapshotQuestions as unknown as SnapshotRow[]).map((row) => row.questions)
  }

  if (!questionsRaw?.length) notFound()

  return (
    <QuizScreen
      assessmentId={params.id}
      attemptId={attemptId!}
      lessonTitle={lesson.title}
      questions={questionsRaw as Pick<Question, 'id' | 'type' | 'question_text' | 'options' | 'concept' | 'order_index'>[]}
      settings={assessmentRaw.settings as AssessmentSettings}
      startedAt={startedAt!}
    />
  )
}
