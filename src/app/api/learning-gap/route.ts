import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { calculateConceptMastery } from '@/lib/quiz/grading'

const querySchema = z.object({
  assessment_id: z.string().uuid(),
  student_id: z.string().uuid().optional(),
})

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const parsed = querySchema.safeParse({
      assessment_id: url.searchParams.get('assessment_id'),
      student_id: url.searchParams.get('student_id') ?? undefined,
    })
    if (!parsed.success) return NextResponse.json({ error: 'Invalid params' }, { status: 400 })

    const { assessment_id, student_id } = parsed.data

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // Students can only query their own data; teachers may pass a student_id
    // RLS on questions/attempts/attempt_answers enforces row-level visibility.
    const targetStudent = student_id ?? user.id

    // Fetch questions from the attempt's snapshot, not the current question set.
    // This ensures the gap analysis uses the same questions the student actually answered.
    const { data: attempt } = await supabase.from('attempts')
      .select('id')
      .eq('assessment_id', assessment_id)
      .eq('student_id', targetStudent)
      .eq('status', 'submitted')
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!attempt) return NextResponse.json({ mastery: [], message: 'No submitted attempt found' })

    // Fetch the snapshot of questions this attempt used
    const { data: snapshotRows } = await supabase.from('attempt_questions')
      .select('question_id, questions!inner(id, concept)')
      .eq('attempt_id', attempt.id)

    // Extract questions from the join result
    type SnapshotRow = { question_id: string; questions: { id: string; concept: string } }
    const questions = (snapshotRows as SnapshotRow[] | null)?.map((row) => row.questions) ?? []

    if (!questions.length) return NextResponse.json({ mastery: [] })

    // RLS: attempt_answers_student_own ensures only the owning student's rows are returned
    const { data: answers } = await supabase.from('attempt_answers')
      .select('question_id, is_correct')
      .eq('attempt_id', attempt.id)

    const mastery = calculateConceptMastery(answers ?? [], questions)

    return NextResponse.json({ mastery })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
