import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { ClassGapChart } from './ClassGapChart'

export default async function ClassGapPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  // Verify ownership
  const { data: classData, error: classError } = await supabase.from('classes')
    .select('id, name, level, subject')
    .eq('id', params.id)
    .eq('teacher_id', user.id)
    .maybeSingle()
  if (classError) throw new Error('Failed to load class data.')
  if (!classData) notFound()

  // Get all published lessons for this class (teacher can pick one)
  const { data: lessons, error: lessonsError } = await supabase.from('lessons')
    .select('id, title, status, is_demo')
    .eq('class_id', params.id)
    .eq('status', 'published')
    .order('updated_at', { ascending: false })
  if (lessonsError) throw new Error('Failed to load lessons.')

  // Get the first published lesson's assessment (if any) as the default
  const firstLessonId = lessons?.[0]?.id
  const isDemo = lessons?.[0]?.is_demo ?? false
  const { data: assessment, error: assessmentError } = firstLessonId
    ? await supabase.from('assessments')
        .select('id, lesson_id')
        .eq('lesson_id', firstLessonId)
        .maybeSingle()
    : { data: null, error: null }
  if (assessmentError) throw new Error('Failed to load assessment.')

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <Link
        href="/teacher/dashboard"
        className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-4"
      >
        ← Back to Dashboard
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-100">{classData.name}</h1>
        <p className="text-sm text-slate-500 mt-1">
          {classData.level} · {classData.subject} · Class-level Learning Gap
        </p>
      </div>

      {/* Demo banner */}
      {isDemo && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2">
          🧪 <span><strong>Sample data</strong> — this class and lesson are seeded demo content.</span>
        </div>
      )}

      {!lessons?.length && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm rounded-xl px-4 py-3">
          No published lessons in this class yet. Publish a lesson with an assessment to see learning gaps.
        </div>
      )}

      {!assessment && lessons && lessons.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm rounded-xl px-4 py-3">
          No assessment found for &quot;{lessons[0].title}&quot;. Generate an assessment from the lesson workspace.
        </div>
      )}

      {assessment && (
        <ClassGapChart
          classId={params.id}
          assessmentId={assessment.id}
          lessonTitle={lessons?.find((l) => l.id === assessment.lesson_id)?.title ?? 'Lesson'}
        />
      )}
    </div>
  )
}
