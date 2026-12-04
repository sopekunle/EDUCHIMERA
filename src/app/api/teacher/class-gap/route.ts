import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { aggregateClassMastery } from '@/lib/quiz/class-mastery'

const querySchema = z.object({
  class_id: z.string().uuid(),
  assessment_id: z.string().uuid(),
})

/**
 * Teacher class-level gap route.
 * Returns aggregated concept mastery across all students in a class who have
 * submitted the given assessment.
 *
 * GET /api/teacher/class-gap?class_id=<uuid>&assessment_id=<uuid>
 *
 * Errors:
 *  400 — invalid/missing params
 *  401 — not authenticated
 *  403 — teacher does not own the class, OR assessment does not belong to the class
 *  500 — database error (safe message, no internal details)
 */
export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const parsed = querySchema.safeParse({
      class_id: url.searchParams.get('class_id'),
      assessment_id: url.searchParams.get('assessment_id'),
    })
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid params' }, { status: 400 })
    }

    const { class_id, assessment_id } = parsed.data

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // ── 1. Verify teacher owns this class ─────────────────────────────────────
    const { data: ownsClass, error: classErr } = await supabase.from('classes')
      .select('id')
      .eq('id', class_id)
      .eq('teacher_id', user.id)
      .maybeSingle()

    if (classErr) {
      console.error('[class-gap] class ownership check failed:', classErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    if (!ownsClass) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // ── 2. Verify assessment belongs to a lesson in this class ─────────────────
    // assessment → lesson.class_id must equal class_id; prevents cross-class data leakage.
    const { data: assessmentRow, error: asmtErr } = await supabase.from('assessments')
      .select('id, lessons!inner(class_id)')
      .eq('id', assessment_id)
      .maybeSingle()

    if (asmtErr) {
      console.error('[class-gap] assessment lookup failed:', asmtErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    if (!assessmentRow) {
      return NextResponse.json({ error: 'Assessment not found' }, { status: 403 })
    }

    type LessonEmbed = { class_id: string }
    const lessonClassId = (assessmentRow.lessons as unknown as LessonEmbed).class_id
    if (lessonClassId !== class_id) {
      return NextResponse.json(
        { error: 'Assessment does not belong to this class' },
        { status: 403 }
      )
    }

    // ── 3. Enrolled students ───────────────────────────────────────────────────
    const { data: enrollments, error: enrollErr } = await supabase.from('enrollments')
      .select('student_id')
      .eq('class_id', class_id)

    if (enrollErr) {
      console.error('[class-gap] enrollments query failed:', enrollErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    console.log('[class-gap] ✓ Enrollments:', enrollments?.length ?? 0)
    if (!enrollments?.length) {
      return NextResponse.json({ mastery: [], studentProfiles: {}, totalStudents: 0 })
    }

    const studentIds = enrollments.map((e) => e.student_id)

    // ── 4. Questions for concept mapping ──────────────────────────────────────
    const { data: questions, error: qErr } = await supabase.from('questions')
      .select('id, concept')
      .eq('assessment_id', assessment_id)

    if (qErr) {
      console.error('[class-gap] questions query failed:', qErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    console.log('[class-gap] ✓ Questions:', questions?.length ?? 0)
    if (!questions?.length) {
      return NextResponse.json({ mastery: [], studentProfiles: {}, totalStudents: 0 })
    }

    // ── 5. Latest submitted attempt per student ────────────────────────────────
    const { data: attempts, error: attErr } = await supabase.from('attempts')
      .select('id, student_id')
      .eq('assessment_id', assessment_id)
      .in('student_id', studentIds)
      .eq('status', 'submitted')
      .order('submitted_at', { ascending: false })

    if (attErr) {
      console.error('[class-gap] attempts query failed:', attErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    console.log('[class-gap] ✓ Submitted attempts:', attempts?.length ?? 0)
    if (!attempts?.length) {
      return NextResponse.json({ mastery: [], studentProfiles: {}, totalStudents: 0 })
    }

    // Keep only the most recent attempt per student
    const latestAttempts = new Map<string, string>()
    for (const attempt of attempts) {
      if (!latestAttempts.has(attempt.student_id)) {
        latestAttempts.set(attempt.student_id, attempt.id)
      }
    }
    const attemptIds = Array.from(latestAttempts.values())
    
    // Invert to attempt_id → student_id for aggregateClassMastery
    const attemptToStudent = new Map<string, string>()
    for (const [studentId, attemptId] of Array.from(latestAttempts.entries())) {
      attemptToStudent.set(attemptId, studentId)
    }

    // ── 6. Answers for those attempts ─────────────────────────────────────────
    // Use service-role client: teacher ownership + assessment-to-class already verified;
    // the RLS policy's multi-join chain doesn't resolve reliably for the teacher session.
    const serviceClient = createServiceClient()
    const { data: answers, error: ansErr } = await serviceClient.from('attempt_answers')
      .select('attempt_id, question_id, is_correct')
      .in('attempt_id', attemptIds)

    if (ansErr) {
      console.error('[class-gap] attempt_answers query failed:', ansErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    console.log('[class-gap] ✓ Attempt answers:', answers?.length ?? 0)
    if (!answers?.length) {
      return NextResponse.json({ mastery: [], studentProfiles: {}, totalStudents: 0 })
    }

    // ── 7. Aggregate (pure function — testable without Supabase) ──────────────
    const { mastery, allWeakStudentIds } = aggregateClassMastery(
      questions,
      answers,
      attemptToStudent
    )

    // ── 8. Fetch profiles for students who got at least one concept wrong ──────
    const { data: profiles, error: profErr } = allWeakStudentIds.length
      ? await supabase.from('profiles').select('id, full_name').in('id', allWeakStudentIds)
      : { data: [], error: null }

    if (profErr) {
      console.error('[class-gap] profiles query failed:', profErr.message)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }

    const studentProfiles = Object.fromEntries(
      (profiles ?? []).map((p) => [p.id, p.full_name ?? 'Student'])
    )

    return NextResponse.json({
      mastery,
      studentProfiles,
      totalStudents: latestAttempts.size,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Server error'
    console.error('[class-gap] unexpected error:', msg)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
