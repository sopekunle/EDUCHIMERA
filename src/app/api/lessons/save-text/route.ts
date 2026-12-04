import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { chunkText } from '@/lib/ai/verify-quote'

const bodySchema = z.object({
  lesson_id: z.string().uuid(),
  text: z.string().min(1).max(100_000),
})

type LessonWithClass = { id: string; classes: { teacher_id: string } }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { lesson_id, text } = bodySchema.parse(body)

    // Authenticated client — RLS lessons_teacher and source_chunks_teacher
    // enforce that only the owning teacher can read/write these rows.
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: lesson } = await supabase.from('lessons')
      .select('id, classes!inner(teacher_id)')
      .eq('id', lesson_id)
      .single()

    // If RLS returns null the teacher doesn't own this lesson
    const typedLesson = lesson as LessonWithClass | null
    if (!typedLesson || typedLesson.classes.teacher_id !== user.id)
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Save pasted_text to the lesson row
    const { error: textSaveErr } = await supabase
      .from('lessons')
      .update({ pasted_text: text })
      .eq('id', lesson_id)
    if (textSaveErr) {
      console.error('/api/lessons/save-text lessons update error:', {
        code: textSaveErr.code,
        operation: 'update_lessons_pasted_text',
      })
      return NextResponse.json({ error: 'Failed to save notes.' }, { status: 500 })
    }

    // Before deleting source_chunks, NULL out any question references to this
    // lesson's chunks. Without migration 008 applied (ON DELETE SET NULL),
    // the delete would be refused with a 23503 FK violation if any question
    // already references one of these chunks.
    // Using service-role here because the authenticated RLS client may not
    // have UPDATE permission on questions (students are denied; teacher RLS
    // may not cover this path). We use a service-role client only for this
    // targeted NULL-out step.
    const service = createServiceClient()

    // Get this lesson's current chunk IDs so we can scope the NULL-out exactly.
    const { data: currentChunks } = await service
      .from('source_chunks')
      .select('id')
      .eq('lesson_id', lesson_id)

    if (currentChunks && currentChunks.length > 0) {
      const chunkIds = currentChunks.map((c: { id: string }) => c.id)
      await service
        .from('questions')
        .update({ source_chunk_id: null })
        .in('source_chunk_id', chunkIds)
      // Ignore errors here: if no questions reference these chunks the update
      // is a no-op; if questions can't be reached the delete will reveal the
      // constraint error below.
    }

    // Delete existing chunks and rebuild the index.
    const { error: deleteErr } = await supabase
      .from('source_chunks')
      .delete()
      .eq('lesson_id', lesson_id)
    if (deleteErr) {
      console.error('/api/lessons/save-text delete error:', {
        code: deleteErr.code,
        hint: deleteErr.hint,
        operation: 'delete_source_chunks',
      })
      return NextResponse.json(
        { error: 'Could not clear previous index entries. Please try again.', error_code: deleteErr.code },
        { status: 500 }
      )
    }

    const chunks = chunkText(text)
    const { data: inserted, error: insertErr } = await supabase
      .from('source_chunks')
      .insert(chunks.map((c) => ({ ...c, lesson_id })))
      .select('id, content, chunk_index')

    if (insertErr) {
      console.error('/api/lessons/save-text insert error:', {
        code: insertErr.code,
        hint: insertErr.hint,
        operation: 'insert_source_chunks',
        chunk_count: chunks.length,
      })
      return NextResponse.json(
        { error: 'Notes saved but indexing failed. Please try Save & Index again.', error_code: insertErr.code },
        { status: 500 }
      )
    }

    return NextResponse.json({ chunks: inserted ?? [] })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
