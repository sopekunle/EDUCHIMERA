import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { LessonWorkspace } from './LessonWorkspace'
import type { Lesson, Question, Assessment, SourceChunk } from '@/types'

type LessonWithClass = Lesson & { is_demo: boolean; classes: { teacher_id: string } }

export default async function LessonPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  const { data: lessonRaw } = await supabase
    .from('lessons')
    .select('*, classes!inner(teacher_id)')
    .eq('id', params.id)
    .single()

  if (!lessonRaw) notFound()
  const lesson = lessonRaw as LessonWithClass
  if (lesson.classes.teacher_id !== user.id) redirect('/teacher/dashboard')

  // Teacher sees only current questions in the workspace.
  // Historical (stale) questions from replaced sources remain linked to past
  // attempt snapshots but are not surfaced here.
  const { data: questionsRaw } = await supabase
    .from('questions')
    .select('*, assessments!inner(lesson_id), source_chunks(content)')
    .eq('assessments.lesson_id', params.id)
    .eq('is_current', true)
    .order('order_index')

  const { data: assessmentRaw } = await supabase
    .from('assessments')
    .select('id, settings')
    .eq('lesson_id', params.id)
    .maybeSingle()

  const { data: sourceChunksRaw } = await supabase
    .from('source_chunks')
    .select('id, content, chunk_index')
    .eq('lesson_id', params.id)
    .order('chunk_index')

  return (
    <LessonWorkspace
      lesson={lesson}
      questions={(questionsRaw ?? []) as Question[]}
      assessment={assessmentRaw as Assessment | null}
      sourceChunks={(sourceChunksRaw ?? []) as SourceChunk[]}
    />
  )
}
