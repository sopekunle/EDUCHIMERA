import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { validateQuestionEdit, resolveKeyToOption, resolveOptionToKey } from '@/lib/quiz/question-edit'

const PatchSchema = z.object({
  question_text: z.string().min(10).max(1000).optional(),
  options: z.array(z.string().min(1).max(400)).min(2).max(4).optional(),
  concept: z.string().min(1).max(200).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  correct_answer: z.string().min(1).max(400).optional(),
})

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()

  // 1. Fetch question + ownership chain (no nested answer_keys here — PostgREST nested
  //    selects run sub-queries under the caller's RLS context, not the service role bypass)
  const { data: question, error: qErr } = await service
    .from('questions')
    .select('id, options, assessments!inner(lessons!inner(classes!inner(teacher_id)))')
    .eq('id', params.id)
    .maybeSingle()

  if (qErr || !question) return NextResponse.json({ error: 'Question not found.' }, { status: 404 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const teacherId = (question as any)?.assessments?.lessons?.classes?.teacher_id
  if (teacherId !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // 2. Direct top-level query on answer_keys — service role bypasses RLS here
  const { data: ak } = await service
    .from('answer_keys')
    .select('correct_answer')
    .eq('question_id', params.id)
    .maybeSingle()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const options: string[] = (question as any).options ?? []
  const rawKey = ak?.correct_answer ?? null

  // Resolve bare key (e.g. "B") to full option string (e.g. "B. The process...") so the
  // UI dropdown can pre-select it. If the key doesn't match any option, return as-is.
  const correct_answer = rawKey !== null ? (resolveKeyToOption(rawKey, options) ?? rawKey) : null

  return NextResponse.json({ correct_answer })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Parse + validate body shape
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 422 })
  }
  const input = parsed.data

  const service = createServiceClient()

  // Fetch current question (options + ownership) — no nested answer_keys select;
  // PostgREST nested selects run under RLS even with the service role client.
  const { data: current, error: fetchErr } = await service
    .from('questions')
    .select('id, options, assessments!inner(lessons!inner(classes!inner(teacher_id)))')
    .eq('id', params.id)
    .maybeSingle()

  if (fetchErr || !current) {
    return NextResponse.json({ error: 'Question not found.' }, { status: 404 })
  }

  // Ownership check
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const teacherId = (current as any)?.assessments?.lessons?.classes?.teacher_id
  if (teacherId !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Direct top-level query on answer_keys — service role bypasses RLS here
  const { data: ak } = await service
    .from('answer_keys')
    .select('correct_answer')
    .eq('question_id', params.id)
    .maybeSingle()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const currentOptions: string[] = (current as any).options ?? []
  const rawKey = ak?.correct_answer ?? ''
  // Resolve stored bare key to full option for validation (which works on full strings)
  const currentCorrectAnswer = resolveKeyToOption(rawKey, currentOptions) ?? rawKey

  // Validate the edit — answer must remain one of the (possibly updated) options
  const validation = validateQuestionEdit(input, { currentOptions, currentCorrectAnswer })
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 422 })
  }

  // Convert the validated full option string back to a bare key for storage
  const keyToStore = resolveOptionToKey(validation.finalCorrectAnswer)

  // Apply question-level updates
  if (
    input.question_text !== undefined ||
    input.options !== undefined ||
    input.concept !== undefined ||
    input.difficulty !== undefined
  ) {
    const patch: Record<string, unknown> = {}
    if (input.question_text !== undefined) patch.question_text = input.question_text
    if (input.options !== undefined) patch.options = input.options
    if (input.concept !== undefined) patch.concept = input.concept
    if (input.difficulty !== undefined) patch.difficulty = input.difficulty

    const { error: qErr } = await service.from('questions').update(patch).eq('id', params.id)
    if (qErr) return NextResponse.json({ error: 'Failed to update question.' }, { status: 500 })
  }

  // Always persist the validated final correct_answer (covers the case where options changed
  // but correct_answer was not explicitly sent — validation already confirmed it still matches).
  // Store as bare key to match the existing format (e.g. "B", not "B. The process...").
  const { error: aErr } = await service
    .from('answer_keys')
    .update({ correct_answer: keyToStore })
    .eq('question_id', params.id)
  if (aErr) return NextResponse.json({ error: 'Failed to update answer key.' }, { status: 500 })

  // Return updated question (no answer key — never expose to client)
  const { data: updated, error: refetchErr } = await service
    .from('questions')
    .select('*')
    .eq('id', params.id)
    .single()
  if (refetchErr) return NextResponse.json({ error: 'Saved but could not re-fetch.' }, { status: 500 })

  return NextResponse.json({ question: updated })
}
