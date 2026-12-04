import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Verify ownership: lesson must belong to one of this teacher's classes
  const { data: lesson } = await supabase
    .from('lessons')
    .select('id, classes!inner(teacher_id)')
    .eq('id', params.id)
    .single()

  if (!lesson) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  type LessonWithClass = { id: string; classes: { teacher_id: string }[] }
  const l = lesson as unknown as LessonWithClass
  const ownerId = Array.isArray(l.classes) ? l.classes[0]?.teacher_id : (l.classes as unknown as { teacher_id: string })?.teacher_id
  if (ownerId !== user.id)
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // CASCADE in schema auto-removes source_chunks, assessments, questions,
  // answer_keys, attempts, attempt_answers
  const { error } = await supabase.from('lessons').delete().eq('id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
