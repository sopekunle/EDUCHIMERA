import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { quizSubmitSchema } from '@/lib/validation/schemas'
import { gradeAttempt, validateSubmittedAnswers } from '@/lib/quiz/grading'
import { computeDeadline, isExpired } from '@/lib/quiz/timer'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = quizSubmitSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })

    const { attempt_id, answers } = parsed.data

    // Authenticated client — reads run under RLS as the logged-in student
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // RLS attempts_student_select: student reads only their own rows
    const { data: attempt } = await supabase.from('attempts')
      .select('id, student_id, status, assessment_id, started_at')
      .eq('id', attempt_id)
      .single()
    if (!attempt) return NextResponse.json({ error: 'Attempt not found' }, { status: 404 })
    if (attempt.student_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Already finalized by an earlier request (submitted or expired).
    // Return 409 so the UI navigates to results without re-grading.
    if (attempt.status !== 'in_progress') {
      return NextResponse.json({ error: 'Attempt already submitted' }, { status: 409 })
    }

    // Service-role client for all privileged operations below
    const service = createServiceClient()

    // --- Server-side deadline enforcement -------------------------------------
    // Fetch duration_mins from the assessment (never trust the browser clock).
    const { data: assessment } = await service.from('assessments')
      .select('settings')
      .eq('id', attempt.assessment_id)
      .single()

    const durationMins: number | null = (assessment?.settings as { duration_mins?: number | null })?.duration_mins ?? null
    const deadline = computeDeadline(attempt.started_at, durationMins)

    // 10-second grace window for network latency on legitimate on-time submissions.
    const GRACE_SECS = 10
    if (deadline) {
      const graceDeadline = new Date(new Date(deadline).getTime() + GRACE_SECS * 1000).toISOString()
      if (isExpired(graceDeadline)) {
        // Past grace: finalize as expired with score 0 — no grading.
        // Use WHERE status='in_progress' as an atomic guard: if a concurrent
        // request already finalized this attempt, count will be 0 and we return
        // 409 so the client navigates to results without double-writing.
        const { count } = await service
          .from('attempts')
          .update({
            status: 'expired',
            submitted_at: new Date().toISOString(),
            score_pct: 0,
          })
          .eq('id', attempt_id)
          .eq('status', 'in_progress')    // atomic guard
          .select('id')                   // needed to get a count

        if (!count) {
          // Another request finalized it first — just send the client to results
          return NextResponse.json({ error: 'Attempt already submitted' }, { status: 409 })
        }

        // Expired: results page renders for 'expired' status (shows 0 score)
        return NextResponse.json(
          { error: 'Time expired', score_pct: 0, expired: true },
          { status: 410 }   // 410 Gone — distinct from 409 so UI knows to show results
        )
      }
    }

    // --- Question-ID validation -------------------------------------------------
    // Fetch the question IDs from the attempt's snapshot, not from all versions.
    // After replacement, grading must use only the questions this attempt started
    // with, not whatever is currently active. Using service-role so the student's
    // RLS enrollment check cannot be manipulated — the attempt ownership check
    // above already proves they own this attempt.
    const { data: snapshotRows } = await service.from('attempt_questions')
      .select('question_id')
      .eq('attempt_id', attempt_id)

    if (!snapshotRows?.length) {
      return NextResponse.json({ error: 'Attempt has no question snapshot' }, { status: 500 })
    }

    const canonicalIds = snapshotRows.map((row: { question_id: string }) => row.question_id)

    // --- Fill blanks for unanswered questions -----------------------------------
    // If the student submits fewer answers than questions (e.g. timer auto-submit),
    // fill the missing ones with blank strings so grading counts them as incorrect.
    const submittedIds = answers.map((a) => a.question_id)
    const missingIds = canonicalIds.filter((id: string) => !submittedIds.includes(id))
    const paddedAnswers = [
      ...answers,
      ...missingIds.map((id: string) => ({ question_id: id, selected_answer: '' })),
    ]

    const validation = validateSubmittedAnswers(paddedAnswers, canonicalIds)

    if (!validation.valid) {
      // Generic message — do not reveal which IDs were invalid
      return NextResponse.json({ error: 'Invalid answers' }, { status: 422 })
    }

    // --- Fetch answer keys ------------------------------------------------------
    // answer_keys: restricted table; the restrictive RLS policy denies any
    // student-authenticated read; grading must use service-role.
    const { data: keys } = await service.from('answer_keys')
      .select('question_id, correct_answer')
      .in('question_id', validation.questionIds)

    if (!keys || keys.length === 0) return NextResponse.json({ error: 'No answer keys found' }, { status: 500 })

    const result = gradeAttempt(paddedAnswers, keys)

    // --- Atomic finalization via RPC -------------------------------------------
    // finalize_attempt_submission() runs claim + answer writes + score update in
    // a single Postgres transaction (SECURITY DEFINER). Only the first concurrent
    // request that successfully transitions status IN_PROGRESS → submitted proceeds;
    // all others receive {success: false, error: 'already_finalized'} and no
    // answer rows are written by them. This prevents concurrent requests from
    // overwriting each other's answer rows before the status guard fires.
    const rpcPayload = result.per_question.map((pq) => ({
      question_id: pq.question_id,
      selected_answer: paddedAnswers.find((a) => a.question_id === pq.question_id)?.selected_answer ?? '',
      is_correct: pq.is_correct,
    }))

    const { data: rpcResult, error: rpcError } = await service.rpc('finalize_attempt_submission', {
      p_attempt_id: attempt_id,
      p_answers: rpcPayload,
      p_score_pct: result.score_pct,
      p_expected_status: 'in_progress',
    })

    if (rpcError) {
      console.error('finalize_attempt_submission RPC error:', rpcError)
      return NextResponse.json({ error: 'Failed to save submission' }, { status: 500 })
    }

    const rpcData = rpcResult as { success: boolean; error?: string; score_pct?: number }

    if (!rpcData.success) {
      // Another request finalized it first — navigate client to results
      return NextResponse.json({ error: 'Attempt already submitted' }, { status: 409 })
    }

    return NextResponse.json({
      score_pct: result.score_pct,
      correct_count: result.correct_count,
      total_count: result.total_count,
    })
  } catch (err: unknown) {
    console.error('/api/quiz/submit error:', err)
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
