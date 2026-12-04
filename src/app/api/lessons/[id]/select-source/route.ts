import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'

const bodySchema = z.object({
  // null = use pasted_text; a UUID = use that lesson_file's extracted_text
  file_id: z.string().uuid().nullable(),
})

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const lesson_id = params.id
    if (!z.string().uuid().safeParse(lesson_id).success) {
      return NextResponse.json({ error: 'Invalid lesson ID' }, { status: 400 })
    }

    const body = await request.json()
    const { file_id } = bodySchema.parse(body)

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // Ownership check via RLS (authenticated client; lessons_teacher policy)
    const { data: lesson } = await supabase
      .from('lessons')
      .select('id, classes!inner(teacher_id)')
      .eq('id', lesson_id)
      .single()
    // PostgREST returns the joined relation as an array even for a many-to-one
    // foreign key (lessons.class_id → classes.id).
    type LessonWithClass = { id: string; classes: { teacher_id: string }[] }
    const lessonRow = lesson as LessonWithClass | null
    if (!lessonRow || lessonRow.classes[0]?.teacher_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // If a file_id is provided, verify it belongs to this lesson before
    // setting it as active. Use service-role to avoid RLS complications on
    // the lesson_files read.
    if (file_id !== null) {
      const service = createServiceClient()
      const { data: fileRow } = await service
        .from('lesson_files')
        .select('id, lesson_id, file_name')
        .eq('id', file_id)
        .single()
      if (!fileRow || fileRow.lesson_id !== lesson_id) {
        return NextResponse.json({ error: 'File not found for this lesson' }, { status: 404 })
      }
    }

    const { error: updateErr } = await supabase
      .from('lessons')
      .update({ active_file_id: file_id })
      .eq('id', lesson_id)
    if (updateErr) {
      return NextResponse.json({ error: 'Failed to update source selection' }, { status: 500 })
    }

    return NextResponse.json({ active_file_id: file_id })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
